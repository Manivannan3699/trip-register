import { RangePicker } from "@/components/range";
import { ReportView, type Kind } from "@/components/report-view";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { monthStart } from "@/lib/format";
import { filterSchema } from "@/lib/schemas";
import { requirePage, rpc } from "@/lib/server";
import type { ReportRow, TripPage } from "@/lib/types";
export const metadata = { title: "Reports" };
const KINDS = ["statement", "day", "week", "month", "company", "vehicle", "route", "vehicle_type", "user"];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePage("reports.view"), raw = await searchParams, f = filterSchema.parse(raw), all = "start" in raw;
  const kind = (KINDS.includes(raw.kind) ? raw.kind : "statement") as Kind, start = f.start ?? (all ? "" : monthStart(me.today)), end = f.end ?? (all ? "" : me.today), p = { start, end, company: f.company, without: f.without };
  const [lists, rows, trips] = await Promise.all([rpc<Lists>("get_lists"), kind === "statement" ? [] : rpc<ReportRow[]>("trip_report", { p, p_group: kind }), kind === "statement" ? rpc<TripPage>("list_trips", { p: { ...p, size: 500, sort: [{ id: "trip_date" }, { id: "s_no" }] } }) : null]);
  return <><div className="no-print"><PageHead title="Reports" /><RangePicker start={start} end={end} /></div><ReportView {...{ kind, start, end, rows, trips, lists }} company={f.company} without={f.without} /></>;
}
