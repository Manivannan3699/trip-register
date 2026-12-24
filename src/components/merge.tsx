"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { listAction } from "@/app/actions";
import type { ListItem, ListKind } from "@/lib/fields";
import { count } from "@/lib/format";
import { useCan } from "./shell";
import { Button, Dialog } from "./ui";
export type Pair = { kind: ListKind; from: ListItem; to: ListItem; sure: boolean };
export function MergeList({ pairs }: { pairs: Pair[] }) {
  const can = useCan(), router = useRouter(), [ask, setAsk] = useState<{ kind: ListKind; from: ListItem; to: ListItem } | null>(null), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); const r = await listAction(ask!.kind, "merge", ask!.from.name, ask!.to.name); setBusy(false); setAsk(null); if (r.ok) toast.success(`${count(r.data)} trips now say ${ask!.to.name}`); else toast.error(r.error); router.refresh(); };
  return <><ul className="divide-y">{pairs.map((p) => <li key={p.kind + p.from.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5"><span className="min-w-0 flex-1 basis-60"><b className="font-medium">{p.from.name}</b> <span className="num text-soft">({count(p.from.used)})</span> looks like <b className="font-medium">{p.to.name}</b> <span className="num text-soft">({count(p.to.used)})</span></span>{can("lists.manage") && <><Button onClick={() => setAsk(p)}>Change to {p.to.name}</Button><Button variant="ghost" onClick={() => setAsk({ ...p, from: p.to, to: p.from })}>Other way</Button></>}</li>)}</ul>
    <Dialog open={!!ask} onClose={() => setAsk(null)} title={`Change ${ask?.from.name} to ${ask?.to.name}?`} footer={<><Button onClick={() => setAsk(null)}>Cancel</Button><Button variant="primary" busy={busy} onClick={go}>Change {count(ask?.from.used ?? 0)} trips</Button></>}><p>Every trip that says {ask?.from.name} will say {ask?.to.name}, and {ask?.from.name} is removed from the list. Each trip keeps the old name in its history.</p></Dialog></>;
}
