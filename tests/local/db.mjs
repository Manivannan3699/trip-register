// Creates a fresh test database from the real migration files.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
export const ADMIN_URL = process.env.TEST_PG_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/postgres";
export async function freshDatabase(name) {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = ADMIN_URL.replace(/\/[^/]*$/, `/${name}`);
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  const root = path.resolve(import.meta.dirname, "../..");
  await pool.query(fs.readFileSync(path.join(root, "tests/local/shim.sql"), "utf8"));
  for (const f of fs.readdirSync(path.join(root, "supabase/migrations")).sort()) await pool.query(fs.readFileSync(path.join(root, "supabase/migrations", f), "utf8"));
  return pool;
}
/** Runs fn as a signed-in user, the way Supabase's API does: role + JWT claims, one transaction. */
export async function asUser(pool, uid, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(uid ? { sub: uid, role: "authenticated" } : { role: "anon" })]);
    await c.query(`set local role ${uid ? "authenticated" : "anon"}`);
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}
export async function rpc(pool, uid, fn, args = {}) {
  const k = Object.keys(args);
  if (![fn, ...k].every((x) => /^[a-z_]+$/.test(x))) throw new Error("bad name");
  const vals = k.map((x) => (args[x] !== null && typeof args[x] === "object" && !(x === "p_ids") ? JSON.stringify(args[x]) : args[x]));
  return asUser(pool, uid, async (c) => (await c.query(`select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(", ")}) as r`, vals)).rows[0].r);
}
