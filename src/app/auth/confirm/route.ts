import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { rpc } from "@/lib/server";
import { supabase } from "@/lib/supabase/server";
/** Where links in confirmation and password-reset emails land. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, reset = q.get("next") === "/reset-password";
  const client = await supabase(), code = q.get("code"), hash = q.get("token_hash");
  const { error } = code ? await client.auth.exchangeCodeForSession(code) : hash ? await client.auth.verifyOtp({ token_hash: hash, type: (q.get("type") ?? "email") as EmailOtpType }) : { error: true };
  if (error) return NextResponse.redirect(new URL(reset ? "/forgot-password?expired=1" : "/login?confirmed=1", req.url));
  if (!reset) await rpc("log_event", { p_action: "LOGIN" }).catch(() => {});
  return NextResponse.redirect(new URL(reset ? "/reset-password" : "/dashboard", req.url));
}
