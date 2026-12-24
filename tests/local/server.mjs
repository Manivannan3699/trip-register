// A small stand-in for Supabase's login and data API, used only by the browser tests so they
// can run without Docker. The database behind it is real PostgreSQL with the real migrations.
import http from "node:http";
import crypto from "node:crypto";
import { freshDatabase, rpc } from "./db.mjs";
const PORT = Number(process.env.PORT ?? 54321);
const pool = await freshDatabase(process.env.TEST_DB ?? "trip_e2e");
const refresh = new Map(), codes = new Map(), mails = [];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const KEY = crypto.randomBytes(32);
const sign = (s) => crypto.createHmac("sha256", KEY).update(s).digest("base64url");
const token = (u) => { const s = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000), session_id: crypto.randomUUID() })}`; return `${s}.${sign(s)}`; };
const verify = (h) => { const t = (h ?? "").replace("Bearer ", ""); const i = t.lastIndexOf("."); if (i < 0 || sign(t.slice(0, i)) !== t.slice(i + 1)) return null; return JSON.parse(Buffer.from(t.split(".")[1], "base64url")).sub; };
const pub = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.email_confirmed_at, user_metadata: u.raw_user_meta_data, app_metadata: { provider: "email" }, identities: [{}], created_at: u.created_at });
const session = (u) => { const r = crypto.randomUUID(); refresh.set(r, u.id); return { access_token: token(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: r, user: pub(u) }; };
const hash = (p) => crypto.scryptSync(p, "test-only", 32).toString("hex");
const user = async (col, v) => (await pool.query(`select * from auth.users where ${col} = $1`, [v])).rows[0];
const err = (code, error_code, msg) => [code, { code, error_code, msg }];
async function mail(kind, u, redirect, challenge) { const code = crypto.randomUUID(); codes.set(code, { id: u.id, challenge }); mails.push({ kind, to: u.email, link: `${redirect}${redirect.includes("?") ? "&" : "?"}code=${code}` }); }
async function handle(req, url, body) {
  const p = url.pathname, uid = verify(req.headers.authorization);
  if (p === "/test/mails") return [200, mails];
  if (p === "/test/super-admin") return [200, (await pool.query("select private.make_super_admin($1) r", [body.email])).rows[0]];
  if (p === "/auth/v1/signup") {
    if (await user("email", body.email.toLowerCase())) return [200, { id: crypto.randomUUID(), email: body.email, identities: [] }];
    try { await pool.query("insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1,$2,$3)", [body.email.toLowerCase(), hash(body.password), body.data ?? {}]); }
    catch { return err(500, "unexpected_failure", "Database error saving new user"); }
    const u = await user("email", body.email.toLowerCase()); await mail("signup", u, url.searchParams.get("redirect_to"), body.code_challenge); return [200, pub(u)];
  }
  if (p === "/auth/v1/recover") { const u = await user("email", body.email.toLowerCase()); if (u) await mail("recovery", u, url.searchParams.get("redirect_to"), body.code_challenge); return [200, {}]; }
  if (p === "/auth/v1/token") {
    const g = url.searchParams.get("grant_type");
    if (g === "password") { const u = await user("email", body.email.toLowerCase()); if (!u || u.encrypted_password !== hash(body.password)) return err(400, "invalid_credentials", "Invalid login credentials"); if (!u.email_confirmed_at) return err(400, "email_not_confirmed", "Email not confirmed"); return [200, session(u)]; }
    if (g === "refresh_token") { const id = refresh.get(body.refresh_token); return id ? [200, session(await user("id", id))] : err(400, "refresh_token_not_found", "Invalid Refresh Token"); }
    if (g === "pkce") { const c = codes.get(body.auth_code); codes.delete(body.auth_code); if (!c || crypto.createHash("sha256").update(body.code_verifier).digest("base64url") !== c.challenge) return err(400, "bad_code_verifier", "code challenge does not match"); await pool.query("update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1", [c.id]); return [200, session(await user("id", c.id))]; }
  }
  if (p === "/auth/v1/user") { if (!uid) return err(401, "bad_jwt", "invalid JWT"); if (req.method === "PUT" && body.password) await pool.query("update auth.users set encrypted_password = $1 where id = $2", [hash(body.password), uid]); return [200, pub(await user("id", uid))]; }
  if (p === "/auth/v1/logout") return [204, null];
  if (p.startsWith("/rest/v1/rpc/")) {
    try { return [200, await rpc(pool, uid, p.split("/").pop(), body)]; }
    catch (e) { return [e.code === "42501" ? (uid ? 403 : 401) : 400, { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null }]; }
  }
  return [404, { message: "not found" }];
}
http.createServer((req, res) => {
  let d = ""; req.on("data", (c) => (d += c)); req.on("end", async () => {
    let r; try { r = await handle(req, new URL(req.url, "http://x"), d ? JSON.parse(d) : {}); } catch (e) { console.error(e); r = [500, { message: String(e) }]; }
    res.writeHead(r[0], { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*" }); res.end(r[0] === 204 ? "" : JSON.stringify(r[1]));
  });
}).listen(PORT, () => console.log("test backend on", PORT));
