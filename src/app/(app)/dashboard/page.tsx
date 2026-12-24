import Link from "next/link";
import { Ranking, TripsTrend } from "@/components/charts";
import { LeaveOut } from "@/components/filter-selects";
import { RangePicker } from "@/components/range";
import { Card, Empty, LinkButton, PageHead, Plate } from "@/components/ui";
import { count, day, money, monthStart } from "@/lib/format";
import { filterSchema } from "@/lib/schemas";
import { requirePage, rpc } from "@/lib/server";
import type { Dashboard } from "@/lib/types";
export const metadata = { title: "Dashboard" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePage("trips.view"), raw = await searchParams, f = filterSchema.parse(raw), all = "start" in raw;
  const start = f.start ?? (all ? "" : monthStart(me.today)), end = f.end ?? (all ? "" : me.today);
  const d = await rpc<Dashboard>("dashboard", { p: { start, end, without: f.without } }), link = (q: string) => `/records?${q}${start && `&start=${start}`}${end && `&end=${end}`}${f.without ? `&without=${f.without}` : ""}`;
  if (!d.all) return <><PageHead title="Dashboard" /><Card><Empty title="No trips yet"><p>Import your Excel workbook to bring in every trip, or add the first one by hand.</p><div className="mt-4 flex justify-center gap-2">{me.permissions.includes("trips.import") && <LinkButton href="/import" variant="primary">Import from Excel</LinkButton>}{me.permissions.includes("trips.create") && <LinkButton href="/data-entry">Add a trip</LinkButton>}</div></Empty></Card></>;
  const tiles = [
    { label: "Trips in this period", value: count(d.period.total), sub: `${count(d.all)} in total`, href: link("") },
    { label: "Amount in this period", value: money(d.period.amount), sub: d.period.no_amount ? `${count(d.period.no_amount)} trips have no amount` : "Every trip has an amount", href: link("issue=no_amount") },
    { label: "Trips today", value: count(d.today), sub: `${count(d.week)} this week, ${count(d.month)} this month`, href: `/records?start=${me.today}&end=${me.today}` },
    { label: "Trips missing details", value: count(d.missing), sub: "Blank vehicle, place, type or company", href: "/records?issue=missing" },
  ];
  return <><PageHead title="Dashboard" /><RangePicker start={start} end={end} /><div className="-mt-2 mb-5"><LeaveOut value={f.without} /></div>
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{tiles.map((t) => <Link key={t.label} href={t.href} className="rounded-xl border bg-card p-4 transition-colors hover:border-primary"><p className="text-[13px] text-soft">{t.label}</p><p className="num mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl">{t.value}</p><p className="mt-1 text-[13px] text-soft">{t.sub}</p></Link>)}</div>
    <div className="grid gap-4 xl:grid-cols-3"><div className="xl:col-span-2"><TripsTrend rows={d.trend} by={d.trend_by} /></div><Ranking rows={d.companies} title="Trips by company" first="Company" top={6} /><Ranking rows={d.vehicles} title="Trips by vehicle" first="Vehicle" top={7} /><Ranking rows={d.routes} title="Busiest routes" first="Route" top={7} />
      <Card><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Recently changed</h2><Link href="/records?sort=updated_at.desc" className="text-[13px] font-medium text-link">See all</Link></div><ul className="divide-y">{d.recent.map((t) => <li key={t.id}><Link href={`/records/${t.id}`} className="flex items-center gap-3 py-2.5 hover:bg-hover"><Plate no={t.vehicle_no} /><span className="min-w-0 flex-1 truncate">{t.from_location ?? "?"} → {t.to_location ?? "?"}</span><span className="num shrink-0 text-[13px] text-soft">{day(t.trip_date, "dd MMM")}</span></Link></li>)}</ul></Card>
    </div></>;
}
