import Link from "next/link";
import { MarkAll } from "@/components/account";
import { Card, Empty, PageHead } from "@/components/ui";
import { cn, moment } from "@/lib/format";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Notifications" };
export default async function Page() {
  const me = await requirePage(), list = await rpc<{ id: number; title: string; body: string; link: string | null; read_at: string | null; created_at: string }[]>("my_notifications");
  return <><PageHead title="Notifications">{me.unread > 0 && <MarkAll />}</PageHead><Card className="max-w-3xl p-2 md:p-2">{!list.length ? <Empty title="Nothing yet"><p>Finished imports and account changes appear here.</p></Empty> : <ul className="divide-y">{list.map((n) => <li key={n.id}><Link href={n.link ?? "/notifications"} className="flex gap-3 rounded-lg px-3 py-3 hover:bg-hover"><span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-line" : "bg-primary")}><span className="sr-only">{n.read_at ? "Read" : "Unread"}</span></span><span className="min-w-0 flex-1"><span className="font-medium">{n.title}</span><span className="block break-words text-soft">{n.body}</span></span><span className="shrink-0 text-[13px] text-soft">{moment(n.created_at, me.settings.time_zone)}</span></Link></li>)}</ul>}</Card></>;
}
