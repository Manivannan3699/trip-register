"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LEAVE_OUT, type Lists } from "@/lib/fields";
import { Select } from "./ui";
export const LeaveOutOptions = () => <><option value="">Count all trips</option>{Object.entries(LEAVE_OUT).map(([k, v]) => <option key={k} value={k}>Leave out: {v}</option>)}</>;
export function LeaveOut({ value }: { value?: string }) {
  const router = useRouter(), path = usePathname(), params = useSearchParams();
  return <Select aria-label="Trips to count" value={value ?? ""} onChange={(e) => { const q = new URLSearchParams(params); if (e.target.value) q.set("without", e.target.value); else q.delete("without"); router.push(`${path}?${q}`, { scroll: false }); }} className="w-60">{LeaveOutOptions()}</Select>;
}
export function FilterSelects({ lists, company, vehicle, without }: { lists: Lists; company?: string; vehicle?: string; without?: string }) {
  const router = useRouter(), path = usePathname(), params = useSearchParams();
  const set = (k: string, v: string) => { const q = new URLSearchParams(params); if (v) q.set(k, v); else q.delete(k); router.push(`${path}?${q}`, { scroll: false }); };
  return <div className="mb-5 flex flex-wrap gap-2"><Select aria-label="Company" value={company ?? ""} onChange={(e) => set("company", e.target.value)} className="w-44"><option value="">All companies</option>{lists.companies.map((c) => <option key={c.name}>{c.name}</option>)}</Select><Select aria-label="Vehicle" value={vehicle ?? ""} onChange={(e) => set("vehicle_no", e.target.value)} className="w-44"><option value="">All vehicles</option>{lists.vehicles.map((c) => <option key={c.name}>{c.name}</option>)}</Select><LeaveOut value={without} /></div>;
}
