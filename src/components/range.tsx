"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { cn, presets } from "@/lib/format";
import { useMe } from "./shell";
import { Input } from "./ui";
/** Date presets and a custom range. The choice is kept in the address, so a link shows the same period. */
export function RangePicker({ start, end }: { start: string; end: string }) {
  const router = useRouter(), path = usePathname(), params = useSearchParams(), me = useMe(), [busy, go] = useTransition();
  const set = (s: string, e: string) => { const q = new URLSearchParams(params); q.set("start", s); q.set("end", e); go(() => router.push(`${path}?${q}`, { scroll: false })); };
  return <div className={cn("mb-5 flex flex-wrap items-center gap-2 transition-opacity", busy && "opacity-60")} aria-busy={busy}>
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-lg border bg-card p-1">{Object.values(presets(me.today)).map((p) => <button key={p.label} type="button" ref={(el) => { if (el?.getAttribute("aria-pressed") === "true") el.parentElement!.scrollLeft = el.offsetLeft - el.parentElement!.offsetLeft - 40; }} aria-pressed={p.start === start && p.end === end} onClick={() => set(p.start, p.end)} className={cn("min-h-9 whitespace-nowrap rounded-md px-3 text-[13px] font-medium text-soft hover:text-ink md:min-h-7", p.start === start && p.end === end && "bg-primary text-white hover:text-white")}>{p.label}</button>)}</div>
    <div className="flex items-center gap-2"><Input key={"s" + start} type="date" aria-label="From date" defaultValue={start} max={end || undefined} onBlur={(e) => e.target.value && e.target.value !== start && set(e.target.value, end)} className="w-36" /><span className="text-soft">to</span><Input key={"e" + end} type="date" aria-label="To date" defaultValue={end} min={start || undefined} onBlur={(e) => e.target.value && e.target.value !== end && set(start, e.target.value)} className="w-36" /></div>
  </div>;
}
