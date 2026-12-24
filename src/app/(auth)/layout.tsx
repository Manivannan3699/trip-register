"use client";
import { Truck } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { configured, rpc } from "@/lib/api";
import { SettingsContext, type PublicSettings } from "@/components/auth-forms";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const [s, set] = useState<PublicSettings>({ business_name: "Trip Register", registration_mode: "approval" });
  useEffect(() => { if (configured) rpc<PublicSettings>("public_settings").then(set, () => {}); }, []);
  return <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[5fr_6fr] lg:grid-rows-1">
    <div className="flex flex-col justify-between bg-[#0f172a] px-6 py-6 text-white lg:p-12">
      <p className="flex items-center gap-2.5 font-semibold"><Truck className="size-5 text-[#22d3ee]" aria-hidden />{s.business_name}</p>
      <div className="hidden lg:block"><h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight text-balance">Every trip, vehicle and LLR in one place.</h2><p className="mt-4 max-w-sm text-slate-300">Enter trips from the yard or the office. Everyone sees the same up-to-date register.</p></div>
      <p className="hidden text-sm text-slate-400 lg:block">For staff with an approved account.</p>
    </div>
    <div className="flex items-start justify-center px-5 py-10 lg:items-center"><div className="w-full max-w-sm">{configured ? <SettingsContext value={s}><Suspense>{children}</Suspense></SettingsContext> : <><h1 className="text-2xl font-semibold">Almost ready</h1><p className="mt-2 text-soft">The site is published but not connected to its database yet. Add the Supabase URL and anon key to site.config.json on GitHub.</p></>}</div></div>
  </main>;
}
