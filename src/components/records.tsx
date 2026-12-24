"use client";
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type ColumnSizingState, type VisibilityState } from "@tanstack/react-table";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bookmark, Columns3, Copy, Download, Eye, Filter, History, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { bulkTrips, deleteFilter, patchTrip, saveFilter } from "@/app/actions";
import { exportTrips } from "@/lib/download";
import { ISSUES, LEAVE_OUT, type Lists, type Trip } from "@/lib/fields";
import { cn, count, day, money } from "@/lib/format";
import { parseSort, SORTABLE, type Filters } from "@/lib/schemas";
import type { TripPage } from "@/lib/types";
import { LeaveOutOptions } from "./filter-selects";
import { useCan, useMe } from "./shell";
import { Badge, Button, Card, Combo, Dialog, Empty, Field, IconButton, Input, LinkButton, Plate, Select } from "./ui";

const STORE = "trip-table";
type Look = { hidden: VisibilityState; order: string[]; sizes: ColumnSizingState };
const LABEL: Record<string, string> = { s_no: "S.No", trip_date: "Date", vehicle_no: "Vehicle", from_location: "From", to_location: "To", llr_no: "LLR no", company: "Company", vehicle_type: "Type", amount: "Amount", amount_note: "Amount note", vehicles_diesel: "All vehicles / diesel", extra_notes: "Notes", updated_by: "Changed by" };
const DEFAULT: Look = { hidden: { amount_note: false, vehicles_diesel: false, extra_notes: false, updated_by: false }, order: Object.keys(LABEL), sizes: {} };

export function Records({ page, filters, lists, views }: { page: TripPage; filters: Filters; lists: Lists; views: { id: number; name: string; query: string }[] }) {
  const router = useRouter(), me = useMe(), can = useCan(), [busy, go] = useTransition(), fmt = me.settings.date_format;
  const [look, setLook] = useState<Look>(DEFAULT), [ready, setReady] = useState(false), [picked, setPicked] = useState<Record<string, boolean>>({}), [panel, setPanel] = useState(false), [cols, setCols] = useState(false);
  const [ask, setAsk] = useState<{ ids: number[]; what: string } | null>(null), [bulk, setBulk] = useState(false), [view, setView] = useState<string | null>(null), [progress, setProgress] = useState("");
  const size = filters.size ?? 50, at = filters.page ?? 1, pages = Math.max(1, Math.ceil(page.total / size)), sort = parseSort(filters.sort), deleted = filters.deleted === "1";
  const editable = (t: Trip) => !t.deleted_at && (can("trips.edit") || (can("trips.edit_own") && t.mine));
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(STORE) ?? "null") as Look | null; if (s?.order?.length === DEFAULT.order.length) setLook(s); } catch {} setReady(true); }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(STORE, JSON.stringify(look)); } catch {} }, [look, ready]);

  const query = (patch: Partial<Record<keyof Filters, string | number | undefined>>) => { const q = new URLSearchParams(); for (const [k, v] of Object.entries({ ...filters, page: undefined, ...patch })) if (v !== undefined && v !== "" && v !== 0) q.set(k, String(v)); return q.toString(); };
  const set = (patch: Parameters<typeof query>[0]) => { setPicked({}); go(() => router.push(`/records?${query(patch)}`, { scroll: false })); };
  // Search as you type, half a second after the last key
  const [q, setQ] = useState(filters.q ?? ""), typed = useRef(false);
  useEffect(() => { if (!typed.current) setQ(filters.q ?? ""); }, [filters.q]);
  useEffect(() => { if (!typed.current) return; const t = setTimeout(() => { typed.current = false; set({ q: q.trim() }); }, 500); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSort = (id: string, add: boolean) => { const cur = sort.find((s) => s.id === id), next = !cur ? { id, desc: false } : !cur.desc ? { id, desc: true } : null; const list = add ? [...sort.filter((s) => s.id !== id), ...(next ? [next] : [])] : next ? [next] : []; set({ sort: list.map((s) => `${s.id}.${s.desc ? "desc" : "asc"}`).join(",") }); };
  const save = async (t: Trip, patch: Parameters<typeof patchTrip>[2]) => {
    const r = await patchTrip(t.id, t.version, patch);
    if (!r.ok) toast.error(r.error); else if (r.data.conflict) toast.warning(`${r.data.conflict.updated_by ?? "Someone"} changed trip ${t.s_no} first. The latest values are shown now; make your change again if it is still needed.`); else toast.success(`Trip ${t.s_no} updated`);
    router.refresh();
  };
  const run = async (ids: number[], action: "delete" | "restore" | "update", patch = {}) => { const r = await bulkTrips(ids, action, patch); setAsk(null); if (!r.ok) { toast.error(r.error); return; } toast.success(`${count(r.data)} ${r.data === 1 ? "trip" : "trips"} ${{ delete: "deleted", restore: "restored", update: "changed" }[action]}${r.data < ids.length ? `. ${ids.length - r.data} could not be changed.` : ""}`); setPicked({}); setBulk(false); router.refresh(); };
  const download = async (format: "xlsx" | "csv" | "pdf", ids?: number[]) => { setProgress("Preparing"); try { await exportTrips(filters, format, me.settings, ids, (d, t) => setProgress(`${count(d)} of ${count(t)}`)); } catch (e) { toast.error((e as Error).message); } setProgress(""); };

  const actions = (t: Trip) => <span className="flex">{t.deleted_at ? can("trips.restore") && <IconButton label={`Restore trip ${t.s_no}`} onClick={() => run([t.id], "restore")}><RotateCcw /></IconButton> : <>
    {can("trips.delete") && <IconButton label={`Delete trip ${t.s_no}`} className="order-last" onClick={() => setAsk({ ids: [t.id], what: `trip ${t.s_no}` })}><Trash2 /></IconButton>}
    {editable(t) && <Link href={`/records/${t.id}/edit`} aria-label={`Edit trip ${t.s_no}`} title="Edit" className="inline-flex size-10 items-center justify-center rounded-lg text-soft hover:bg-hover hover:text-ink md:size-8"><Pencil className="size-4" /></Link>}
    {can("trips.create") && <Link href={`/data-entry?copy=${t.id}`} aria-label={`Duplicate trip ${t.s_no}`} title="Duplicate" className="inline-flex size-10 items-center justify-center rounded-lg text-soft hover:bg-hover hover:text-ink md:size-8"><Copy className="size-4" /></Link>}</>}
    <Link href={`/records/${t.id}`} aria-label={`View trip ${t.s_no} and its history`} title="View and history" className="order-first inline-flex size-10 items-center justify-center rounded-lg text-soft hover:bg-hover hover:text-ink md:size-8">{t.deleted_at ? <History className="size-4" /> : <Eye className="size-4" />}</Link></span>;

  const columns = useMemo<ColumnDef<Trip>[]>(() => Object.keys(LABEL).map((id) => ({ id, accessorKey: id, header: LABEL[id], size: { s_no: 66, trip_date: 116, vehicle_no: 134, from_location: 122, to_location: 122, llr_no: 88, company: 92, vehicle_type: 76, amount: 96, amount_note: 170, extra_notes: 200, vehicles_diesel: 170 }[id] ?? 140, minSize: 60 })), []);
  const table = useReactTable({ data: page.rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => String(r.id), manualSorting: true, manualPagination: true, columnResizeMode: "onChange", state: { columnVisibility: look.hidden, columnOrder: look.order, columnSizing: look.sizes, rowSelection: picked },
    onRowSelectionChange: setPicked, onColumnVisibilityChange: (u) => setLook((l) => ({ ...l, hidden: typeof u === "function" ? u(l.hidden) : u })), onColumnSizingChange: (u) => setLook((l) => ({ ...l, sizes: typeof u === "function" ? u(l.sizes) : u })) });
  const ids = Object.keys(picked).filter((k) => picked[k]).map(Number);
  const cell = (id: string, t: Trip) => {
    switch (id) {
      case "trip_date": return day(t.trip_date, fmt);
      case "vehicle_no": return <Plate no={t.vehicle_no} />;
      case "amount": return <Inline label={`Amount of trip ${t.s_no}`} text={money(t.amount)} value={t.amount == null ? "" : String(t.amount)} strike={t.crossed_out} can={editable(t)} right onSave={(v) => { if (v !== "" && !/^\d{1,9}(\.\d{1,2})?$/.test(v)) { toast.error("Enter a number, such as 2300"); return; } void save(t, { amount: v === "" ? null : Number(v) }); }} />;
      case "llr_no": return <Inline label={`LLR of trip ${t.s_no}`} text={t.llr_no ?? ""} value={t.llr_no ?? ""} can={editable(t)} onSave={(v) => void save(t, { llr_no: v || null })} />;
      default: return String(t[id as keyof Trip] ?? "");
    }
  };
  const move = (id: string, by: number) => setLook((l) => { const o = [...l.order], i = o.indexOf(id), j = i + by; if (j < 0 || j >= o.length) return l; [o[i], o[j]] = [o[j], o[i]]; return { ...l, order: o }; });
  const chips = (["start", "end", "vehicle_no", "from_location", "to_location", "company", "vehicle_type", "llr_no", "issue", "without", "q"] as const).filter((k) => filters[k]);
  const chip = (k: (typeof chips)[number]) => ({ start: "From date", end: "To date", vehicle_no: "Vehicle", from_location: "From", to_location: "To", company: "Company", vehicle_type: "Type", llr_no: "LLR", issue: "Check", without: "Left out", q: "Search" })[k] + ": " + (k === "start" || k === "end" ? day(filters[k], fmt) : k === "issue" ? ISSUES[filters.issue!]?.label ?? "" : k === "without" ? LEAVE_OUT[filters.without!] : filters[k]);

  return <>
    <Card className="mb-3 p-3 md:p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" aria-label="Search these trips" placeholder="Search all columns" value={q} onChange={(e) => { typed.current = true; setQ(e.target.value); }} className="w-full md:h-9 md:w-64" />
        <Button aria-expanded={panel} onClick={() => setPanel(!panel)}><Filter className="size-4" />Filters</Button>
        <Select aria-label="Saved views" value="" onChange={(e) => { const v = views.find((x) => String(x.id) === e.target.value); if (v) { setPicked({}); router.push(`/records?${v.query}`); } }} className="w-40 md:h-9"><option value="">Saved views</option>{views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>
        <IconButton label="Save this view" className="md:size-9" onClick={() => setView("")}><Bookmark /></IconButton>
        <Button className="hidden md:inline-flex" onClick={() => setCols(true)}><Columns3 className="size-4" />Columns</Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">{(can("trips.restore") || can("trips.delete")) && <Button variant="ghost" aria-pressed={deleted} onClick={() => set({ deleted: deleted ? undefined : "1", page: undefined })}>{deleted ? "Back to trips" : "Deleted trips"}</Button>}
          {can("trips.export") && !deleted && <Select aria-label="Export these trips" value="" disabled={!!progress || !page.total} onChange={(e) => void download(e.target.value as "xlsx")} className="w-36 md:h-9"><option value="">{progress || "Export"}</option><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option><option value="pdf">PDF</option></Select>}</div>
      </div>
      {panel && <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["start", "end"] as const).map((k) => <Field key={k} label={k === "start" ? "From date" : "To date"}>{(p) => <Input {...p} type="date" defaultValue={filters[k]} key={filters[k] ?? ""} onBlur={(e) => e.target.value !== (filters[k] ?? "") && set({ [k]: e.target.value })} />}</Field>)}
        {([["vehicle_no", "vehicles"], ["company", "companies"], ["from_location", "locations"], ["to_location", "locations"], ["vehicle_type", "vehicle_types"]] as const).map(([k, l]) => <Field key={k} label={LABEL[k]}>{(p) => <Combo {...p} placeholder="Any" value={filters[k] ?? ""} onChange={(v) => set({ [k]: v })} options={lists[l].map((x) => x.name)} />}</Field>)}
        <Field label="LLR no contains">{(p) => <Input {...p} defaultValue={filters.llr_no} key={filters.llr_no ?? ""} onBlur={(e) => e.target.value !== (filters.llr_no ?? "") && set({ llr_no: e.target.value })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />}</Field>
        <Field label="Trips to count">{(p) => <Select {...p} value={filters.without ?? ""} onChange={(e) => set({ without: e.target.value })}>{LeaveOutOptions()}</Select>}</Field>
        <Field label="Show only">{(p) => <Select {...p} value={filters.issue ?? ""} onChange={(e) => set({ issue: e.target.value })}><option value="">Any</option>{Object.entries(ISSUES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}</Field>
      </div>}
      {chips.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{chips.map((k) => <button key={k} type="button" onClick={() => set({ [k]: undefined })} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] hover:bg-hover">{chip(k)}<X className="size-3.5 text-soft" aria-label="Remove" /></button>)}<button type="button" onClick={() => { setPicked({}); router.push(deleted ? "/records?deleted=1" : "/records"); }} className="px-2 text-[13px] font-medium text-link">Clear all</button></div>}
    </Card>
    <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-soft" aria-live="polite"><span><b className="num font-semibold text-ink">{count(page.total)}</b> {deleted ? "deleted " : ""}trips</span><span>Total <b className="num font-semibold text-ink">{money(page.amount)}</b></span>{page.no_amount > 0 && <span>{count(page.no_amount)} without an amount</span>}</p>
    {ids.length > 0 && <div className="pop sticky top-16 z-20 mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-primary bg-card p-2 pl-4 shadow-md"><b className="font-medium">{ids.length} selected</b>{deleted ? <Button onClick={() => run(ids, "restore")}>Restore</Button> : <>{(can("trips.edit") || can("trips.edit_own")) && <Button onClick={() => setBulk(true)}>Change</Button>}{can("trips.export") && <Button disabled={!!progress} onClick={() => void download("xlsx", ids)}><Download className="size-4" />Excel</Button>}{can("trips.delete") && <Button onClick={() => setAsk({ ids, what: `${ids.length} trips` })}>Delete</Button>}</>}<Button variant="ghost" onClick={() => setPicked({})}>Clear</Button></div>}

    <Card className={cn("p-0 transition-opacity md:p-0", busy && "opacity-60")} aria-busy={busy}>
      {!page.rows.length ? <Empty title={deleted ? "No deleted trips" : "No trips match"}>{!deleted && (chips.length ? <p>Remove a filter to see more.</p> : can("trips.import") ? <LinkButton href="/import" variant="primary" className="mt-3">Import from Excel</LinkButton> : null)}</Empty> : <>
        <div className="hidden max-h-[calc(100dvh-15rem)] overflow-auto rounded-t-xl md:block"><table style={{ width: table.getTotalSize() + 210, minWidth: "100%" }} className="table-fixed border-separate border-spacing-0">
          <thead className="sticky top-0 z-10"><tr>
            <th className="w-10 border-b bg-hover px-3"><input type="checkbox" aria-label="Select this page" className="size-4 align-middle accent-primary" checked={table.getIsAllRowsSelected()} ref={(el) => { if (el) el.indeterminate = table.getIsSomeRowsSelected(); }} onChange={table.getToggleAllRowsSelectedHandler()} /></th>
            {table.getHeaderGroups()[0].headers.map((h) => { const s = sort.find((x) => x.id === h.id), able = (SORTABLE as readonly string[]).includes(h.id); return <th key={h.id} style={{ width: h.getSize() }} aria-sort={s ? (s.desc ? "descending" : "ascending") : undefined} className={cn("group relative border-b bg-hover px-3 py-2 text-left font-medium text-soft", h.id === "amount" && "text-right")}>
              {able ? <button type="button" title="Sort. Hold Shift to sort by more than one column." onClick={(e) => toggleSort(h.id, e.shiftKey)} className="inline-flex items-center gap-1 hover:text-ink">{flexRender(h.column.columnDef.header, h.getContext())}{s && (s.desc ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />)}</button> : LABEL[h.id]}
              <span aria-hidden onMouseDown={h.getResizeHandler()} onTouchStart={h.getResizeHandler()} onDoubleClick={() => h.column.resetSize()} className="absolute inset-y-1 right-0 w-1.5 cursor-col-resize rounded bg-line opacity-0 group-hover:opacity-100" /></th>; })}
            <th className="sticky right-0 w-[150px] border-b border-l bg-hover px-3 text-left font-medium text-soft">Actions</th></tr></thead>
          <tbody>{table.getRowModel().rows.map((r) => <tr key={r.id} className={cn("hover:bg-hover", r.getIsSelected() && "bg-primary/10")}><td className="border-b px-3"><input type="checkbox" aria-label={`Select trip ${r.original.s_no}`} className="size-4 align-middle accent-primary" checked={r.getIsSelected()} onChange={r.getToggleSelectedHandler()} /></td>
            {r.getVisibleCells().map((c) => <td key={c.id} title={typeof c.getValue() === "string" ? String(c.getValue()) : undefined} className={cn("truncate border-b px-3 py-1.5", c.column.id === "amount" && "text-right")}>{cell(c.column.id, r.original)}</td>)}<td className="sticky right-0 border-b border-l bg-card px-1">{actions(r.original)}</td></tr>)}</tbody></table></div>
        <ul className="divide-y md:hidden">{page.rows.map((t) => <li key={t.id} className="p-3"><Link href={`/records/${t.id}`} className="block"><span className="flex items-center justify-between gap-2"><Plate no={t.vehicle_no} /><b className={cn("num font-semibold", t.crossed_out && "line-through")}>{money(t.amount) || <span className="font-normal text-soft">No amount</span>}</b></span><span className="mt-1.5 block font-medium">{t.from_location ?? "?"} → {t.to_location ?? "?"}</span><span className="num mt-0.5 block text-[13px] text-soft">{day(t.trip_date, fmt)} · {t.company ?? "No company"} · LLR {t.llr_no ?? "none"} · No {t.s_no}</span></Link><div className="-mb-1 -ml-2.5 mt-1 flex items-center">{actions(t)}<label className="ml-auto flex min-h-10 items-center gap-2 text-[13px] text-soft"><input type="checkbox" className="size-4 accent-primary" checked={!!picked[t.id]} onChange={() => setPicked((p) => ({ ...p, [t.id]: !p[t.id] }))} />Select</label></div></li>)}</ul>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t p-2 pl-4 text-soft"><span className="num">Page {count(at)} of {count(pages)}</span><div className="flex items-center gap-2"><Select aria-label="Trips per page" value={size} onChange={(e) => { document.cookie = `rows=${e.target.value};path=/;max-age=31536000;samesite=lax`; set({ size: Number(e.target.value) }); }} className="w-32 md:h-9">{[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} per page</option>)}</Select><IconButton label="Previous page" disabled={at <= 1} onClick={() => set({ page: at - 1 })}><ArrowLeft /></IconButton><IconButton label="Next page" disabled={at >= pages} onClick={() => set({ page: at + 1 })}><ArrowRight /></IconButton></div></div></>}
    </Card>

    <Dialog open={!!ask} onClose={() => setAsk(null)} title={`Delete ${ask?.what}?`} footer={<><Button onClick={() => setAsk(null)}>Keep</Button><Button variant="danger" onClick={() => run(ask!.ids, "delete")}>Delete {ask?.what}</Button></>}><p>They move to Deleted trips, where an admin can restore them.</p></Dialog>
    <Dialog open={cols} onClose={() => setCols(false)} title="Columns" footer={<><Button variant="ghost" onClick={() => setLook(DEFAULT)}>Reset to default</Button><Button variant="primary" onClick={() => setCols(false)}>Done</Button></>}><ul>{look.order.map((id, i) => <li key={id} className="flex items-center justify-between"><label className="flex min-h-9 flex-1 items-center gap-2.5"><input type="checkbox" className="size-4 accent-primary" checked={look.hidden[id] !== false} onChange={(e) => setLook((l) => ({ ...l, hidden: { ...l.hidden, [id]: e.target.checked } }))} />{LABEL[id]}</label><IconButton label={`Move ${LABEL[id]} left`} disabled={i === 0} onClick={() => move(id, -1)}><ArrowUp /></IconButton><IconButton label={`Move ${LABEL[id]} right`} disabled={i === look.order.length - 1} onClick={() => move(id, 1)}><ArrowDown /></IconButton></li>)}</ul></Dialog>
    <Dialog open={view !== null} onClose={() => setView(null)} title="Save or remove a view" footer={<Button variant="primary" onClick={async () => { const r = await saveFilter(view ?? "", query({})); if (!r.ok) { toast.error(r.error === "That already exists." ? "You already have a view with that name." : r.error); return; } toast.success("View saved"); setView(null); router.refresh(); }}>Save view</Button>}><Field label="Name for the current filters and sorting">{(p) => <Input {...p} autoFocus maxLength={60} value={view ?? ""} onChange={(e) => setView(e.target.value)} />}</Field>{views.length > 0 && <ul className="mt-4 divide-y border-t">{views.map((v) => <li key={v.id} className="flex items-center justify-between py-1">{v.name}<IconButton label={`Remove ${v.name}`} onClick={async () => { const r = await deleteFilter(v.id); if (!r.ok) toast.error(r.error); router.refresh(); }}><Trash2 /></IconButton></li>)}</ul>}</Dialog>
    {bulk && <BulkEdit n={ids.length} lists={lists} onClose={() => setBulk(false)} onSave={(p) => run(ids, "update", p)} />}
    {deleted && <p className="mt-3"><Badge>Deleted trips are not counted in any total or report.</Badge></p>}
  </>;
}

function Inline({ text, value, label, can, right, strike, onSave }: { text: string; value: string; label: string; can: boolean; right?: boolean; strike?: boolean; onSave: (v: string) => void }) {
  const [on, set] = useState(false), done = useRef(false);
  if (!on) return can ? <button type="button" title="Click to edit" aria-label={`${label}: ${text || "blank"}. Edit`} onClick={() => { done.current = false; set(true); }} className={cn("-mx-1.5 min-h-7 w-[calc(100%+.75rem)] truncate rounded px-1.5 text-left hover:ring-1 hover:ring-line", right && "text-right", strike && "line-through")}>{text || <span className="text-soft">Add</span>}</button> : <span className={cn(strike && "line-through")}>{text}</span>;
  const finish = (v: string, keep: boolean) => { if (done.current) return; done.current = true; set(false); if (keep && v.trim() !== value) onSave(v.trim()); };
  return <input autoFocus aria-label={label} defaultValue={value} onFocus={(e) => e.target.select()} onBlur={(e) => finish(e.target.value, true)} onKeyDown={(e) => { if (e.key === "Enter") finish(e.currentTarget.value, true); if (e.key === "Escape") finish("", false); }} className={cn("h-7 w-full rounded border bg-card px-1.5", right && "text-right")} />;
}
function BulkEdit({ n, lists, onClose, onSave }: { n: number; lists: Lists; onClose: () => void; onSave: (p: Record<string, unknown>) => Promise<void> }) {
  const [field, setField] = useState("company"), [value, setValue] = useState(""), [busy, setBusy] = useState(false);
  const kind = ({ company: "companies", vehicle_no: "vehicles", vehicle_type: "vehicle_types", from_location: "locations", to_location: "locations" } as Record<string, keyof Lists>)[field];
  const bad = field === "amount" ? !/^\d{1,9}(\.\d{1,2})?$/.test(value) : !value;
  return <Dialog open onClose={onClose} title={`Change ${n} trips`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={bad} busy={busy} onClick={async () => { setBusy(true); await onSave({ [field]: field === "amount" ? Number(value) : value }); setBusy(false); }}>Change {n} trips</Button></>}><div className="grid gap-4 sm:grid-cols-2"><Field label="Field">{(p) => <Select {...p} value={field} onChange={(e) => { setField(e.target.value); setValue(""); }}>{["company", "amount", "trip_date", "vehicle_no", "vehicle_type", "from_location", "to_location"].map((k) => <option key={k} value={k}>{LABEL[k]}</option>)}</Select>}</Field><Field label="New value for all of them">{(p) => kind ? <Select {...p} value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose</option>{lists[kind].filter((x) => x.active).map((x) => <option key={x.name}>{x.name}</option>)}</Select> : <Input {...p} type={field === "trip_date" ? "date" : "text"} inputMode={field === "amount" ? "decimal" : undefined} value={value} onChange={(e) => setValue(e.target.value)} />}</Field></div></Dialog>;
}
