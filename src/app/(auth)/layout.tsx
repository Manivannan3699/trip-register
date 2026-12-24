import { Truck } from "lucide-react";
import { rpc } from "@/lib/server";
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const s = await rpc<{ business_name: string }>("public_settings").catch(() => ({ business_name: "Trip Register" }));
  return <main className="grid min-h-dvh lg:grid-cols-[5fr_6fr]">
    <div className="flex flex-col justify-between bg-[#0f172a] px-6 py-6 text-white lg:p-12">
      <p className="flex items-center gap-2.5 font-semibold"><Truck className="size-5 text-[#22d3ee]" aria-hidden />{s.business_name}</p>
      <div className="hidden lg:block"><h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight text-balance">Every trip, vehicle and LLR in one place.</h2><p className="mt-4 max-w-sm text-slate-300">Enter trips from the yard or the office. Everyone sees the same up-to-date register.</p></div>
      <p className="hidden text-sm text-slate-400 lg:block">For staff with an approved account.</p>
    </div>
    <div className="flex items-start justify-center px-5 py-10 lg:items-center"><div className="w-full max-w-sm">{children}</div></div>
  </main>;
}
