"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { listAction } from "@/app/actions";
import type { ListItem, ListKind, Lists } from "@/lib/fields";
import { cn, count } from "@/lib/format";
import { Badge, Button, Card, Dialog, Field, Input } from "./ui";
const NAMES: Record<ListKind, [string, string]> = { vehicles: ["Vehicles", "vehicle number"], locations: ["Places", "place"], companies: ["Companies", "company"], vehicle_types: ["Vehicle types", "type"] };
export function ListEditor({ lists }: { lists: Lists }) {
  const router = useRouter(), [kind, setKind] = useState<ListKind>("vehicles"), [name, setName] = useState(""), [edit, setEdit] = useState<ListItem | null>(null), [target, setTarget] = useState(""), [busy, setBusy] = useState(false);
  const act = async (a: Parameters<typeof listAction>[1], n: string, t?: string, msg = "Saved") => { setBusy(true); const r = await listAction(kind, a, n, t); setBusy(false); if (!r.ok) { toast.error(r.error); return; } toast.success(a === "merge" ? `${count(r.data)} trips changed` : msg); setName(""); setEdit(null); router.refresh(); };
  return <><div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border bg-card p-1 sm:w-fit" role="tablist">{(Object.keys(NAMES) as ListKind[]).map((k) => <button key={k} role="tab" type="button" aria-selected={k === kind} onClick={() => setKind(k)} className={cn("min-h-9 whitespace-nowrap rounded-md px-3 font-medium text-soft", k === kind && "bg-primary text-white")}>{NAMES[k][0]} <span className="num opacity-70">{lists[k].length}</span></button>)}</div>
    <Card className="max-w-3xl"><form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void act("add", name); }}><Input aria-label={`New ${NAMES[kind][1]}`} placeholder={`New ${NAMES[kind][1]}`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /><Button type="submit" variant="primary" disabled={!name.trim()} busy={busy && !edit}>Add</Button></form>
      <ul className="divide-y">{lists[kind].map((x) => <li key={x.name} className="flex flex-wrap items-center gap-2 py-1.5"><span className={cn("min-w-0 flex-1 truncate font-medium", !x.active && "text-soft")}>{x.name}</span>{!x.active && <Badge>Hidden</Badge>}<span className="num text-soft">{count(x.used)} trips</span><Button variant="ghost" onClick={() => { setEdit(x); setTarget(""); }}>Change</Button></li>)}</ul></Card>
    <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.name ?? ""}>{edit && <div className="space-y-5"><div><Field label="Rename, or merge into another name" hint={`${count(edit.used)} trips will change.`}>{(p) => <Input {...p} list="names" value={target} maxLength={60} onChange={(e) => setTarget(e.target.value)} />}</Field><datalist id="names">{lists[kind].filter((x) => x.name !== edit.name).map((x) => <option key={x.name} value={x.name} />)}</datalist><Button className="mt-2" variant="primary" busy={busy} disabled={!target.trim() || target.trim() === edit.name} onClick={() => act("merge", edit.name, target)}>Change every trip</Button></div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-4"><Button disabled={busy} onClick={() => act("toggle", edit.name)}>{edit.active ? "Hide from the entry form" : "Show in the entry form"}</Button>{edit.used === 0 && <Button disabled={busy} onClick={() => act("delete", edit.name, undefined, "Removed")}>Remove</Button>}</div></div>}</Dialog></>;
}
