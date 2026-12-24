// GitHub Pages cannot send security headers, so each page carries its own policy:
// only this site's files and the exact inline scripts of that page may run, and data can only go to Supabase.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import site from "../site.config.json" with { type: "json" };
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || site.supabaseUrl).trim().replace(/\/+$/, "");
let n = 0;
for (const f of fs.readdirSync("out", { recursive: true })) {
  if (!f.endsWith(".html")) continue;
  const file = path.join("out", f), html = fs.readFileSync(file, "utf8");
  const hashes = new Set([...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash("sha256").update(m[1]).digest("base64")}'`));
  const csp = ["default-src 'self'", `script-src 'self' ${[...hashes].join(" ")}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", `connect-src 'self'${url ? ` ${url} ${url.replace(/^http/, "ws")}` : ""}`, `frame-src ${site.invoiceUrl ? new URL(site.invoiceUrl).origin : "'none'"}`, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join("; ");
  const out = html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`);
  if (out === html) throw new Error(`No <head> in ${f}`);
  fs.writeFileSync(file, out); n++;
}
fs.writeFileSync("out/.nojekyll", "");
console.log(`Security policy added to ${n} pages`);
