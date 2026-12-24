"use client";
import { useEffect } from "react";
import { rpc, supabase } from "@/lib/api";
import { useRouter } from "@/lib/nav";
/** Where links in confirmation and password-reset emails land. */
export default function Page() {
  const router = useRouter();
  useEffect(() => {
    const reset = new URLSearchParams(location.search).get("next") === "/reset-password", failed = /[#&]error/.test(location.hash);
    void supabase().auth.getSession().then(async ({ data }) => {
      if (failed || !data.session) { router.replace(reset ? "/forgot-password?expired=1" : failed ? "/login?expired=1" : "/login?confirmed=1"); return; }
      if (!reset) await rpc("log_event", { p_action: "LOGIN" }).catch(() => {});
      router.replace(reset ? "/reset-password" : "/dashboard");
    });
  }, [router]);
  return <main className="p-10 text-center text-soft" role="status">One moment</main>;
}
