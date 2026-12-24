import { notFound } from "next/navigation";
import { HistoryList } from "@/components/history";
import { TripActions } from "@/components/trip-actions";
import { Badge, Card, PageHead, Plate } from "@/components/ui";
import type { Trip } from "@/lib/fields";
import { day, moment, money } from "@/lib/format";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Trip" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePage("trips.view"), id = Number((await params).id), s = me.settings;
  if (!Number.isSafeInteger(id)) notFound();
  const t = await rpc<(Trip & { history: Parameters<typeof HistoryList>[0]["rows"] }) | null>("get_trip", { p_id: id });
  if (!t) notFound();
  const rows: [string, React.ReactNode][] = [["Date", day(t.trip_date, s.date_format)], ["Vehicle", <Plate key="v" no={t.vehicle_no} />], ["From", t.from_location], ["To", t.to_location], ["LLR no", t.llr_no], ["Company", t.company], ["Vehicle type", t.vehicle_type], ["Amount", t.amount != null && <span className={t.crossed_out ? "line-through" : ""}>{money(t.amount)}</span>], ["Amount note", t.amount_note], ["All vehicles / diesel", t.vehicles_diesel], ["Month and year", new Date(t.trip_date).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })], ["Notes", t.extra_notes]];
  return <><PageHead title={`Trip ${t.s_no}`} sub={<span className="flex flex-wrap gap-1.5">{t.deleted_at && <Badge tone="bad">Deleted</Badge>}{t.crossed_out && <Badge tone="warn">Amount crossed out in Excel</Badge>}{t.imported && <Badge>From Excel</Badge>}</span>}><TripActions trip={t} /></PageHead>
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]"><Card><dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k}><dt className="text-[13px] text-soft">{k}</dt><dd className="mt-0.5 break-words font-medium">{v || <span className="font-normal text-soft">Blank</span>}</dd></div>)}</dl><p className="mt-5 border-t pt-3 text-[13px] text-soft">Added by {t.created_by ?? "a removed user"}, {moment(t.created_at, s.time_zone)}. Last changed {moment(t.updated_at, s.time_zone)}.</p></Card>
      <Card><h2 className="mb-3 font-semibold">History</h2><HistoryList rows={t.history} zone={s.time_zone} imported={t.imported} /></Card></div></>;
}
