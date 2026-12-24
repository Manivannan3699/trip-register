"use client";
import { Printer } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { fetchTrips, tripDoc, writeDoc, type Doc, type Format } from "@/lib/download";
import { LEAVE_OUT, type Lists } from "@/lib/fields";
import type { Filters } from "@/lib/schemas";
import { count, day, money, period, shift } from "@/lib/format";
import type { ReportRow, TripPage } from "@/lib/types";
import { LeaveOut } from "./filter-selects";
import { TripsTrend } from "./charts";
import { useCan, useMe } from "./shell";
import { Button, Card, Empty, Plate, Select } from "./ui";
export const REPORTS = { statement: "Company statement", day: "Daily", week: "Weekly", month: "Monthly", company: "By company", vehicle: "By vehicle", route: "By route", vehicle_type: "By vehicle type", user: "By person who entered it" } as const;
const FIRST: Record<string, string> = { day: "Date", week: "Week", month: "Month", company: "Company", vehicle: "Vehicle", route: "Route", vehicle_type: "Vehicle type", user: "Entered by" };
export type Kind = keyof typeof REPORTS;
export function ReportView({ kind, start, end, company, without, rows, trips, lists }: { kind: Kind; start: string; end: string; company?: string; without?: Filters["without"]; rows: ReportRow[]; trips: TripPage | null; lists: Lists }) {
  const me = useMe(), can = useCan(), router = useRouter(), path = usePathname(), params = useSearchParams(), [busy, setBusy] = useState(false), fmt = me.settings.date_format;
  const set = (k: string, v: string) => { const q = new URLSearchParams(params); if (v) q.set(k, v); else q.delete(k); router.push(`${path}?${q}`, { scroll: false }); };
  const when = (start || end ? `${start ? day(start, fmt) : "the beginning"} to ${end ? day(end, fmt) : "today"}` : "All dates") + (without ? `. Left out: ${LEAVE_OUT[without].toLowerCase()}` : ""), title = kind === "statement" ? `Statement ${company ?? "all companies"}` : `${REPORTS[kind]} report${company ? ` ${company}` : ""}`;
  const label = (l: string) => (kind === "day" ? day(l, fmt) : kind === "week" ? `${day(l, fmt)} to ${day(shift(l, 6), fmt)}` : kind === "month" ? period(l, "month") : l);
  const sum = rows.reduce((a, r) => ({ trips: a.trips + r.trips, amount: a.amount + Number(r.amount), no: a.no + r.no_amount }), { trips: 0, amount: 0, no: 0 });
  const get = async (format: Format) => { setBusy(true); try {
    const doc: Doc = kind === "statement" ? tripDoc(await fetchTrips({ start: start || undefined, end: end || undefined, company, without, sort: "trip_date.asc,s_no.asc" }, undefined, () => {}), title, when) : { title, sub: when, headers: [FIRST[kind], "Trips", "Without amount", "Amount"], right: [1, 2, 3], rows: rows.map((r) => [label(r.label), r.trips, r.no_amount, Number(r.amount)]), footer: ["Total", sum.trips, sum.no, sum.amount] };
    await writeDoc(doc, format, me.settings); } catch (e) { toast.error((e as Error).message); } setBusy(false); };
  const th = "px-4 py-2 font-medium", right = th + " text-right";
  return <>
    <div className="no-print mb-4 flex flex-wrap items-center gap-2"><Select aria-label="Report" value={kind} onChange={(e) => set("kind", e.target.value)} className="w-56">{Object.entries(REPORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select><Select aria-label="Company" value={company ?? ""} onChange={(e) => set("company", e.target.value)} className="w-44"><option value="">All companies</option>{lists.companies.map((c) => <option key={c.name}>{c.name}</option>)}</Select>
      <LeaveOut value={without} /><div className="ml-auto flex gap-2">{can("trips.export") && <><Button busy={busy} variant="primary" onClick={() => get("pdf")}>PDF</Button><Button disabled={busy} onClick={() => get("xlsx")}>Excel</Button></>}<Button onClick={() => print()}><Printer className="size-4" />Print</Button></div></div>
    {(kind === "day" || kind === "month") && rows.length > 1 && <div className="no-print mb-4"><TripsTrend rows={rows} by={kind} title="Trips" /></div>}
    <Card className="overflow-hidden p-0 md:p-0"><div className="border-b px-4 py-4"><p className="font-semibold">{me.settings.business_name}</p>{me.settings.business_address && <p className="text-[13px] text-soft">{me.settings.business_address}</p>}<h2 className="mt-3 text-lg font-semibold">{title}</h2><p className="text-soft">{when}</p></div>
      {kind === "statement" ? !trips?.total ? <Empty title="No trips in this period" /> : <><div className="overflow-x-auto"><table className="w-full whitespace-nowrap"><thead className="bg-hover text-left text-soft"><tr>{["Date", "Vehicle", "From", "To", "LLR no"].map((h) => <th key={h} className={th}>{h}</th>)}<th className={right}>Amount</th></tr></thead><tbody>{trips.rows.map((t) => <tr key={t.id} className="border-t"><td className="px-4 py-1.5">{day(t.trip_date, fmt)}</td><td className="px-4"><Plate no={t.vehicle_no} /></td><td className="px-4">{t.from_location}</td><td className="px-4">{t.to_location}</td><td className="px-4">{t.llr_no}</td><td className="px-4 text-right">{money(t.amount)}</td></tr>)}</tbody><tfoot><tr className="border-t bg-hover font-semibold"><td className="px-4 py-2" colSpan={5}>{count(trips.total)} trips</td><td className="px-4 text-right">{money(trips.amount)}</td></tr></tfoot></table></div>{trips.total > trips.rows.length && <p className="border-t px-4 py-3 text-soft">Showing the first {count(trips.rows.length)} trips. The PDF and Excel files have all {count(trips.total)}.</p>}</>
        : !rows.length ? <Empty title="No trips in this period" /> : <div className="overflow-x-auto"><table className="w-full"><thead className="bg-hover text-left text-soft"><tr><th className={th}>{FIRST[kind]}</th><th className={right}>Trips</th><th className={right}>Without amount</th><th className={right}>Amount</th></tr></thead><tbody>{rows.map((r) => <tr key={r.label} className="border-t"><td className="px-4 py-2">{label(r.label)}</td><td className="px-4 text-right">{count(r.trips)}</td><td className="px-4 text-right">{count(r.no_amount)}</td><td className="px-4 text-right">{money(r.amount)}</td></tr>)}</tbody><tfoot><tr className="border-t bg-hover font-semibold"><td className="px-4 py-2">Total</td><td className="px-4 text-right">{count(sum.trips)}</td><td className="px-4 text-right">{count(sum.no)}</td><td className="px-4 text-right">{money(sum.amount)}</td></tr></tfoot></table></div>}
    </Card></>;
}
