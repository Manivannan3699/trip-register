import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env, lifetime, REMEMBER } from "./cookies";
export async function supabase() {
  const jar = await cookies(), { url, key } = env();
  return createServerClient(url, key, { cookies: {
    getAll: () => jar.getAll(),
    setAll: (list) => { try { for (const c of list) jar.set(c.name, c.value, lifetime(c.options, jar.get(REMEMBER)?.value)); } catch { /* pages cannot set cookies; the proxy does it */ } },
  } });
}
