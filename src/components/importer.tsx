"use client";
import { CheckCircle2, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { finishImport, importBatch, startImport, undoImport, type BatchResult } from "@/app/actions";
import { autoMap, convert, MAX_FILE_MB, readFile, toCsv, type Sheet, type Target } from "@/lib/excel";
import { FIELDS } from "@/lib/fields";
import { count, day, money } from "@/lib/format";
import { useMe } from "./shell";
import { Badge, Button, Card, Dialog, LinkButton, Plate, Select } from "./ui";

type Done = { job: string; inserted: number; updated: number; skipped: number; renumbered: BatchResult["renumbered"]; failed: BatchResult["failed"]; error?: string };
const MODES = { skip: ["Add new trips, skip ones already here", "Safest. Use this for the first import, and any time you import the same workbook again."], update: ["Add new trips and update matching ones", "Trips already here are changed to match the file. Every change is kept in the trip's history."], insert: ["Add every row as a new trip", "Creates duplicates if the file was imported before."] } as const;
const BATCH = 250;

export function Importer() {
  const me = useMe(), router = useRouter(), input = useRef<HTMLInputElement>(null), stop = useRef(false);
  const [file, setFile] = useState(""), [sheets, setSheets] = useState<Sheet[]>([]), [at, setAt] = useState(0), [map, setMap] = useState<Target[]>([]), [mode, setMode] = useState<keyof typeof MODES>("skip");
  const [reading, setReading] = useState(false), [error, setError] = useState(""), [sent, setSent] = useState<number | null>(null), [done, setDone] = useState<Done | null>(null), [ask, setAsk] = useState(false), [over, setOver] = useState(false);
  const sheet = sheets[at], result = useMemo(() => (sheet ? convert(sheet, map, me.today) : null), [sheet, map, me.today]);
  const errors = result?.problems.filter((p) => p.level === "error") ?? [], groups = useMemo(() => { const g = new Map<string, { column: string; message: string; level: string; rows: number[] }>(); for (const p of result?.problems ?? []) { const message = p.message.replace(/row \d+/, "an earlier row"), k = p.column + message, x = g.get(k) ?? { column: p.column, message, level: p.level, rows: [] }; x.rows.push(p.row); g.set(k, x); } return [...g.values()].sort((a, b) => a.level.localeCompare(b.level) || b.rows.length - a.rows.length); }, [result]);
  const missing = ["trip_date", "vehicle_no"].filter((k) => !map.includes(k as Target));

  const open = async (f?: File) => {
    if (!f) return;
    setError(""); setDone(null); setSheets([]);
    if (f.size > MAX_FILE_MB * 1048576) { setError(`This file is larger than ${MAX_FILE_MB} MB.`); return; }
    setReading(true); setFile(f.name);
    try {
      const { default: X } = await import("exceljs/dist/exceljs.min.js");
      const s = (await readFile(f.name, await f.arrayBuffer(), () => new X.Workbook())).sort((a, b) => autoMap(b.headers).filter((t) => t !== "note" && t !== "ignore").length * 1e6 + b.rows.length - (autoMap(a.headers).filter((t) => t !== "note" && t !== "ignore").length * 1e6 + a.rows.length));
      if (!s.length) throw new Error("No rows were found in this file.");
      setSheets(s); setAt(0); setMap(autoMap(s[0].headers));
    } catch (e) { setError(e instanceof Error && /^(This|No) /.test(e.message) ? e.message : "This file could not be read. It may be damaged or have a password."); }
    setReading(false);
  };
  // On a slow connection a file can be chosen before the page is ready to notice
  useEffect(() => { const early = input.current?.files?.[0]; if (early) void open(early); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    if (!result || !sheet) return;
    setAsk(false); setSent(0); stop.current = false;
    const sum: Done = { job: "", inserted: 0, updated: 0, skipped: 0, renumbered: [], failed: [] };
    const job = await startImport(file, mode, result.rows.length).catch(() => null);
    if (!job?.ok) { setSent(null); toast.error(job?.error ?? "Could not reach the server."); return; }
    sum.job = job.data;
    for (let i = 0; i < result.rows.length; i += BATCH) {
      if (stop.current) { sum.error = "You stopped the import."; break; }
      const r = await importBatch(sum.job, result.rows.slice(i, i + BATCH)).catch(() => ({ ok: false as const, error: "The connection dropped." }));
      if (!r.ok) { sum.error = r.error; break; }
      sum.inserted += r.data.inserted; sum.updated += r.data.updated; sum.skipped += r.data.skipped; sum.renumbered.push(...r.data.renumbered); sum.failed.push(...r.data.failed);
      setSent(Math.min(i + BATCH, result.rows.length));
    }
    await finishImport(sum.job, !sum.error).catch(() => null);
    setSent(null); setDone(sum); router.refresh();
  };
  const reportFile = () => { const extra = done ? [...done.failed.map((f) => [f.row, "", "not imported", f.error, ""]), ...done.renumbered.map((r) => [r.row, "S.No", "changed", `Now trip ${r.now}`, r.was ?? "blank"])] : []; const u = URL.createObjectURL(new Blob([toCsv(["Excel row", "Column", "Level", "Problem", "Value"], [...result!.problems.map((p) => [p.row, p.column, p.level, p.message, p.value]), ...extra])], { type: "text/csv" })), a = document.createElement("a"); a.href = u; a.download = "import-report.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };

  if (done) return <Card><div className="flex items-start gap-3">{done.error ? <TriangleAlert className="mt-0.5 size-5 text-warn" /> : <CheckCircle2 className="mt-0.5 size-5 text-ok" />}<div><h2 className="font-semibold">{done.error ? "The import stopped part way" : "Import finished"}</h2>{done.error && <p className="mt-1">{done.error} The trips below are saved. Import the same file again with “skip ones already here” to add the rest.</p>}
    <ul className="num mt-3 space-y-1"><li><b>{count(done.inserted)}</b> trips added</li>{done.updated > 0 && <li><b>{count(done.updated)}</b> updated</li>}{done.skipped > 0 && <li><b>{count(done.skipped)}</b> already here, not changed</li>}{done.failed.length > 0 && <li className="text-bad"><b>{count(done.failed.length)}</b> could not be added</li>}{done.renumbered.length > 0 && <li><b>{count(done.renumbered.length)}</b> got a new S.No because theirs was blank or already used</li>}</ul>
    <div className="mt-4 flex flex-wrap gap-2"><LinkButton href="/records" variant="primary">See trips</LinkButton><LinkButton href="/data-quality">Check data quality</LinkButton><Button onClick={reportFile}>Download import report</Button>{done.inserted > 0 && me.permissions.includes("trips.delete") && <Button onClick={async () => { const r = await undoImport(done.job); if (r.ok) { toast.success(`${count(r.data)} trips moved to Deleted`); setDone(null); setSheets([]); router.refresh(); } else toast.error(r.error); }}>Undo this import</Button>}<Button variant="ghost" onClick={() => { setDone(null); setSheets([]); }}>Import another file</Button></div></div></div></Card>;

  return <div className="space-y-4">
    {!sheet && <Card className="p-3 md:p-3"><button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]); }} className={`flex w-full flex-col items-center rounded-lg border-2 border-dashed px-4 py-14 ${over ? "border-primary bg-hover" : ""}`}><Upload className="mb-3 size-6 text-soft" aria-hidden /><span className="font-medium">{reading ? `Reading ${file}` : "Choose an Excel or CSV file"}</span><span className="mt-1 text-soft">.xlsx or .csv, up to {MAX_FILE_MB} MB. Nothing is saved until you confirm.</span></button></Card>}
    <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Excel or CSV file" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
    {error && <p role="alert" className="rounded-lg border border-bad/40 px-4 py-3 text-bad">{error}</p>}
    {sheet && result && <>
      <Card><div className="flex flex-wrap items-center gap-3"><FileSpreadsheet className="size-5 text-ok" aria-hidden /><b className="min-w-0 break-all font-semibold">{file}</b>{sheets.length > 1 && <Select aria-label="Worksheet" value={at} onChange={(e) => { const i = Number(e.target.value); setAt(i); setMap(autoMap(sheets[i].headers)); }} className="w-44">{sheets.map((s, i) => <option key={s.name} value={i}>Sheet: {s.name}</option>)}</Select>}<Button variant="ghost" className="ml-auto" onClick={() => setSheets([])}>Change file</Button></div>
        <div className="num mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Trips ready", result.rows.length], ["Rows with errors", errors.length], ["Warnings", result.problems.length - errors.length], ["Blank rows left out", result.blank]].map(([l, n]) => <div key={l} className="rounded-lg border p-3"><p className="text-[13px] text-soft">{l}</p><p className="mt-0.5 text-xl font-semibold">{count(n as number)}</p></div>)}</div></Card>
      <details className="rounded-xl border bg-card" open={missing.length > 0}><summary className="px-5 py-4 font-semibold">Columns {missing.length ? <Badge tone="bad">Date and vehicle must be matched</Badge> : <span className="font-normal text-soft">(matched automatically)</span>}</summary><div className="grid gap-x-6 gap-y-2 border-t p-5 md:grid-cols-2">{map.map((t, i) => { const used = sheet.rows.some((r) => r.cells[i]?.v != null && String(r.cells[i].v).trim() !== ""); return used && <label key={i} className="flex items-center gap-3"><span className="w-1/2 truncate">{sheet.headers[i] || <span className="text-soft">Unlabelled column {i + 1}</span>}</span><Select value={t} onChange={(e) => setMap(map.map((m, j) => (j === i ? (e.target.value as Target) : m === e.target.value && m !== "note" && m !== "ignore" ? "note" : m)))}>{FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}<option value="note">Keep in Notes</option><option value="ignore">Leave out</option></Select></label>; })}</div></details>
      {groups.length > 0 && <Card><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">What we found</h2><Button onClick={reportFile}>Download full report</Button></div><ul className="divide-y">{groups.map((g) => <li key={g.column + g.message} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2"><Badge tone={g.level === "error" ? "bad" : "warn"}>{count(g.rows.length)}</Badge><span className="flex-1 basis-60">{g.column}: {g.message}{g.level === "error" && ". Not imported."}</span><span className="num text-[13px] text-soft">Row {g.rows.slice(0, 5).join(", ")}{g.rows.length > 5 && " …"}</span></li>)}</ul></Card>}
      <Card className="overflow-hidden p-0 md:p-0"><h2 className="px-5 py-4 font-semibold">Preview of the first 8 trips</h2><div className="overflow-x-auto"><table className="w-full whitespace-nowrap"><thead className="bg-hover text-left text-soft"><tr>{["Row", "S.No", "Date", "Vehicle", "From", "To", "LLR", "Company", "Type", "Amount", "Amount note"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead><tbody>{result.rows.slice(0, 8).map((r) => <tr key={r.row} className="border-t"><td className="px-3 py-2 text-soft">{r.row}</td><td className="px-3">{r.s_no ?? "New"}</td><td className="px-3">{day(r.trip_date, me.settings.date_format)}</td><td className="px-3"><Plate no={r.vehicle_no ?? null} /></td><td className="px-3">{r.from_location}</td><td className="px-3">{r.to_location}</td><td className="px-3">{r.llr_no}</td><td className="px-3">{r.company}</td><td className="px-3">{r.vehicle_type}</td><td className="px-3 text-right">{money(r.amount)}</td><td className="px-3">{r.amount_note}</td></tr>)}</tbody></table></div></Card>
      <Card><fieldset><legend className="mb-3 font-semibold">If a trip is already in the register</legend><div className="space-y-2">{(Object.keys(MODES) as (keyof typeof MODES)[]).map((k) => <label key={k} className="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary"><input type="radio" name="mode" className="mt-0.5 size-4 accent-primary" checked={mode === k} onChange={() => setMode(k)} /><span><span className="font-medium">{MODES[k][0]}</span><span className="block text-soft">{MODES[k][1]}</span></span></label>)}</div></fieldset>
        <Button variant="primary" className="mt-4" disabled={!result.rows.length || missing.length > 0} onClick={() => setAsk(true)}>Import {count(result.rows.length)} {result.rows.length === 1 ? "trip" : "trips"}</Button></Card></>}
    <Dialog open={ask} onClose={() => setAsk(false)} title={`Import ${count(result?.rows.length ?? 0)} trips?`} footer={<><Button onClick={() => setAsk(false)}>Not yet</Button><Button variant="primary" onClick={() => void send()}>Import now</Button></>}><p>{MODES[mode][0]}.{errors.length > 0 && ` ${count(errors.length)} rows with errors will be left out.`} Vehicles, places and companies that are new are added to the lists.</p></Dialog>
    <Dialog open={sent !== null} onClose={() => { stop.current = true; }} title="Importing trips" footer={<Button onClick={() => { stop.current = true; }}>Stop</Button>}><p className="num mb-3" aria-live="polite">{count(sent ?? 0)} of {count(result?.rows.length ?? 0)} sent. Keep this page open.</p><progress className="h-2 w-full accent-primary" value={sent ?? 0} max={result?.rows.length ?? 1} /></Dialog>
  </div>;
}
