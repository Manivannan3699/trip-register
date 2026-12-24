import Link from "next/link";
import { MergeList, type Pair } from "@/components/merge";
import { Badge, Card, Empty, PageHead } from "@/components/ui";
import { ISSUES, type ListKind, type Lists } from "@/lib/fields";
import { count } from "@/lib/format";
import { similar } from "@/lib/similar";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Data quality" };
export default async function Page() {
  await requirePage("reports.view");
  const [d, lists] = await Promise.all([rpc<{ total: number; review: number; issues: Record<string, number> }>("data_quality"), rpc<Lists>("get_lists")]);
  const pairs: Pair[] = (Object.keys(lists) as ListKind[]).flatMap((kind) => similar(lists[kind]).map((p) => ({ kind, ...p }))).sort((a, b) => Number(b.sure) - Number(a.sure) || b.from.used - a.from.used);
  const found = Object.entries(ISSUES).filter(([k]) => d.issues[k] > 0);
  return <><PageHead title="Data quality" sub="Nothing is corrected automatically. You decide on each change." />
    <div className="mb-4 grid grid-cols-3 gap-3">{[["Trips checked", d.total], ["No problem found", d.total - d.review], ["Need a look", d.review]].map(([l, n]) => <Card key={l}><p className="text-[13px] text-soft">{l}</p><p className="num mt-1 text-2xl font-semibold">{count(n as number)}</p></Card>)}</div>
    <div className="grid gap-4 xl:grid-cols-2"><Card><h2 className="mb-1 font-semibold">Trips to look at</h2>{found.length ? <ul className="divide-y">{found.map(([k, i]) => <li key={k}><Link href={`/records?issue=${k}`} className="flex items-start gap-3 py-3 hover:bg-hover"><Badge tone={i.level === "fix" ? "bad" : i.level === "check" ? "warn" : "plain"}><span className="num">{count(d.issues[k])}</span></Badge><span><span className="font-medium">{i.label}</span><span className="block text-soft">{i.help}</span></span></Link></li>)}</ul> : <Empty title="No problems found" />}</Card>
      <Card><h2 className="mb-1 font-semibold">Names that may be the same</h2><p className="text-soft">Two spellings of one name split your counts. Check before changing: some vehicles really do have similar numbers.</p>{pairs.length ? <div className="mt-2"><MergeList pairs={pairs} /></div> : <Empty title="No similar names found" />}</Card></div></>;
}
