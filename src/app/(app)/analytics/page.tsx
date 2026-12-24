import { AmountTrend, Ranking, Share, TripsTrend } from "@/components/charts";
import { FilterSelects } from "@/components/filter-selects";
import { RangePicker } from "@/components/range";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { filterSchema } from "@/lib/schemas";
import { requirePage, rpc } from "@/lib/server";
import type { Dashboard } from "@/lib/types";
export const metadata = { title: "Analytics" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePage("reports.view"), raw = await searchParams, f = filterSchema.parse(raw), all = "start" in raw;
  const start = f.start ?? (all ? "" : me.today.slice(0, 4) + "-01-01"), end = f.end ?? (all ? "" : me.today);
  const [d, lists] = await Promise.all([rpc<Dashboard>("dashboard", { p: { start, end, company: f.company, vehicle_no: f.vehicle_no, without: f.without } }), rpc<Lists>("get_lists")]);
  return <><PageHead title="Analytics" sub="Trips without a numeric amount count as trips but add nothing to amounts." /><RangePicker start={start} end={end} /><FilterSelects lists={lists} company={f.company} vehicle={f.vehicle_no} without={f.without} />
    <div className="grid gap-4 xl:grid-cols-2"><TripsTrend rows={d.trend} by={d.trend_by} /><AmountTrend rows={d.trend} by={d.trend_by} /><Share rows={d.companies} title="Share of trips by company" first="Company" /><Ranking rows={d.vehicles} title="Vehicles" first="Vehicle" top={10} /><Ranking rows={d.routes} title="Routes" first="Route" top={10} /><Ranking rows={d.types} title="Vehicle types" first="Type" /></div></>;
}
