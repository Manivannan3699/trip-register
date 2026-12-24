import { Importer } from "@/components/importer";
import { Badge, Card, PageHead } from "@/components/ui";
import { count, moment } from "@/lib/format";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Import" };
type Job = { id: string; file_name: string; status: string; inserted: number; updated: number; skipped: number; failed: number; created_at: string; by: string };
export default async function Page() {
  const me = await requirePage("trips.import"), jobs = await rpc<Job[]>("recent_imports");
  return <><PageHead title="Import from Excel" /><Importer />{jobs.length > 0 && <Card className="mt-6"><h2 className="mb-2 font-semibold">Earlier imports</h2><ul className="divide-y">{jobs.map((j) => <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5"><span className="min-w-0 flex-1 basis-56 break-all font-medium">{j.file_name}</span><span className="num text-soft">{count(j.inserted)} added, {count(j.updated)} updated, {count(j.skipped)} skipped, {count(j.failed)} failed</span><Badge tone={j.status === "completed" ? "ok" : "warn"}>{{ completed: "Finished", failed: "Stopped", running: "Not finished" }[j.status]}</Badge><span className="text-[13px] text-soft">{j.by}, {moment(j.created_at, me.settings.time_zone)}</span></li>)}</ul></Card>}</>;
}
