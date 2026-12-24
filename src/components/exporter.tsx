"use client";
import { useState } from "react";
import { toast } from "sonner";
import { exportTrips, type Format } from "@/lib/download";
import type { Lists } from "@/lib/fields";
import { count, presets } from "@/lib/format";
import type { Filters } from "@/lib/schemas";
import { LeaveOutOptions } from "./filter-selects";
import { useMe } from "./shell";
import { Button, Card, Field, Input, Select } from "./ui";
export function Exporter({ lists }: { lists: Lists }) {
  const me = useMe(), all = presets(me.today), [r, setR] = useState("month"), [f, setF] = useState({ start: all.month.start, end: all.month.end, company: "", vehicle_no: "", without: "" }), [busy, setBusy] = useState("");
  const go = async (format: Format) => { setBusy("Preparing"); try { await exportTrips({ ...f, start: f.start || undefined, end: f.end || undefined, without: (f.without || undefined) as Filters["without"] }, format, me.settings, undefined, (d, t) => setBusy(`${count(d)} of ${count(t)} trips`)); toast.success("Your file is ready"); } catch (e) { toast.error((e as Error).message); } setBusy(""); };
  return <Card className="max-w-2xl"><div className="grid gap-4 sm:grid-cols-2">
    <Field label="Period" className="sm:col-span-2">{(p) => <Select {...p} value={r} onChange={(e) => { setR(e.target.value); const x = all[e.target.value]; if (x) setF({ ...f, start: x.start, end: x.end }); }}>{Object.entries(all).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}<option value="custom">Custom dates</option></Select>}</Field>
    {r === "custom" && (["start", "end"] as const).map((k) => <Field key={k} label={k === "start" ? "From date" : "To date"}>{(p) => <Input {...p} type="date" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>)}
    <Field label="Company">{(p) => <Select {...p} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })}><option value="">All</option>{lists.companies.map((x) => <option key={x.name}>{x.name}</option>)}</Select>}</Field>
    <Field label="Vehicle">{(p) => <Select {...p} value={f.vehicle_no} onChange={(e) => setF({ ...f, vehicle_no: e.target.value })}><option value="">All</option>{lists.vehicles.map((x) => <option key={x.name}>{x.name}</option>)}</Select>}</Field>
    <Field label="Trips to count" className="sm:col-span-2">{(p) => <Select {...p} value={f.without} onChange={(e) => setF({ ...f, without: e.target.value })}>{LeaveOutOptions()}</Select>}</Field></div>
    <div className="mt-5 flex flex-wrap items-center gap-2"><Button variant="primary" disabled={!!busy} onClick={() => go("xlsx")}>Download Excel</Button><Button disabled={!!busy} onClick={() => go("csv")}>CSV</Button><Button disabled={!!busy} onClick={() => go("pdf")}>PDF</Button><span role="status" className="num text-soft">{busy}</span></div>
    <p className="mt-4 text-[13px] text-soft">The Excel file has the same column names as your workbook and can be imported again.</p></Card>;
}
