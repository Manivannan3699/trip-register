import type { CookieOptions } from "@supabase/ssr";
/** "Keep me signed in" off = session cookies, which the browser drops when it closes. */
export const REMEMBER = "remember";
export function lifetime(options: CookieOptions, remember: string | undefined): CookieOptions {
  if (remember !== "0" || options.maxAge === 0) return options;
  const { maxAge: _m, expires: _e, ...rest } = options;
  return rest;
}
export const env = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not set. See .env.example.");
  return { url, key };
};
