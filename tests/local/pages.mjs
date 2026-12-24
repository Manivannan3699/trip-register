// Serves out/ the way GitHub Pages does: under /trip-register/, folders with a slash, and 404.html.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const BASE = "/trip-register", TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain", ".json": "application/json" };
http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"); let p = decodeURIComponent(u.pathname);
  const send = (code, f) => { r.writeHead(code, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(r); };
  if (!p.startsWith(BASE + "/")) { r.writeHead(404); return r.end("outside the site"); }
  const f = path.join("out", path.normalize(p.slice(BASE.length)));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!p.endsWith("/")) { r.writeHead(301, { location: p + "/" + u.search }); return r.end(); } if (fs.existsSync(path.join(f, "index.html"))) return send(200, path.join(f, "index.html")); }
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return send(200, f);
  send(404, "out/404.html");
}).listen(3100, () => console.log("site on 3100"));
