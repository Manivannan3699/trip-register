import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env, lifetime, REMEMBER } from "@/lib/supabase/cookies";

const OPEN = ["/login", "/register", "/forgot-password", "/auth/confirm"];

export async function proxy(req: NextRequest) {
  const { url, key } = env(), nonce = btoa(crypto.randomUUID()), dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    `connect-src 'self' ${url} ${url.replace(/^http/, "ws")}`, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  const next = () => { const h = new Headers(req.headers); h.set("x-nonce", nonce); h.set("Content-Security-Policy", csp); return NextResponse.next({ request: { headers: h } }); };
  let res = next();
  const client = createServerClient(url, key, { cookies: {
    getAll: () => req.cookies.getAll(),
    setAll: (list) => {
      for (const c of list) req.cookies.set(c.name, c.value);
      res = next();
      for (const c of list) res.cookies.set(c.name, c.value, lifetime(c.options, req.cookies.get(REMEMBER)?.value));
    },
  } });
  const { data: { user } } = await client.auth.getUser(); // asks Supabase, so a revoked session is noticed
  const path = req.nextUrl.pathname, open = OPEN.includes(path);
  const go = (to: string) => { const r = NextResponse.redirect(new URL(to, req.url)); for (const c of res.cookies.getAll()) r.cookies.set(c); return r; };
  if (!user && !open) return go(path === "/" ? "/login" : `/login?next=${encodeURIComponent(path + req.nextUrl.search)}`);
  if (user && (path === "/" || path === "/login" || path === "/register")) return go("/dashboard");
  res.headers.set("Content-Security-Policy", csp);
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico).*)"] };
