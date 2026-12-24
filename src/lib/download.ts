"use client";
import { exportPage, logExport } from "@/app/actions";
import { buildWorkbook, EXPORT_HEADERS, exportRow, toCsv } from "./excel";
import type { Trip } from "./fields";
import { day } from "./format";
import type { Filters } from "./schemas";
import type { Settings } from "./types";

type Cell = string | number | Date | null;
export type Doc = { title: string; sub: string; headers: string[]; rows: Cell[][]; right?: number[]; footer?: Cell[] };
export type Format = "xlsx" | "csv" | "pdf";
function save(data: BlobPart, type: string, name: string) { const u = URL.createObjectURL(new Blob([data], { type })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); }
const safe = (s: string) => s.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, "-").toLowerCase();

/** Reads every matching trip, 1,000 at a time. Permission is checked by the database on each request. */
export async function fetchTrips(f: Filters, ids: number[] | undefined, progress: (done: number, total: number) => void): Promise<Trip[]> {
  const all: Trip[] = [];
  for (let page = 1; ; page++) {
    const r = await exportPage(f, page, ids);
    if (!r.ok) throw new Error(r.error);
    all.push(...r.data.rows); progress(all.length, r.data.total);
    if (r.data.rows.length < 1000) return all;
  }
}
export async function writeDoc(d: Doc, format: Format, s: Settings) {
  const name = `${safe(d.title)}.${format}`, rows = d.footer ? [...d.rows, d.footer] : d.rows;
  if (format === "csv") save(toCsv(d.headers, rows), "text/csv;charset=utf-8", name);
  else if (format === "xlsx") { const { default: X } = await import("exceljs/dist/exceljs.min.js"); save(await buildWorkbook(new X.Workbook(), d.headers, rows, "Report").xlsx.writeBuffer() as ArrayBuffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name); }
  else {
    const [{ jsPDF }, { default: table }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    const pdf = new jsPDF({ orientation: d.headers.length > 8 ? "landscape" : "portrait" }), w = pdf.internal.pageSize.getWidth();
    // the built-in PDF fonts have no rupee sign or arrow
    const txt = (v: Cell) => (v instanceof Date ? day(v.toISOString(), s.date_format) : (v ?? "")).toString().replace(/→/g, "to").replace(/₹/g, "Rs. ");
    const line = (r: Cell[]) => r.map((v, i) => (typeof v === "number" && d.right?.includes(i) ? v.toLocaleString("en-IN") : txt(v)));
    pdf.setFont("helvetica", "bold").setFontSize(15).text(txt(s.business_name), 14, 16);
    pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(90); const lines = pdf.splitTextToSize([s.business_address, s.business_phone].filter(Boolean).join("  |  "), w - 28); pdf.text(lines, 14, 22);
    const y = 24 + lines.length * 4; pdf.setTextColor(15).setFontSize(12).text(txt(d.title), 14, y + 4); pdf.setFontSize(9).setTextColor(90).text(txt(d.sub), 14, y + 9.5);
    table(pdf, { startY: y + 13, head: [d.headers], body: d.rows.map(line), foot: d.footer ? [line(d.footer)] : undefined, showFoot: "lastPage", margin: { left: 14, right: 14, bottom: 16 }, styles: { fontSize: 8, cellPadding: 1.8 }, headStyles: { fillColor: [15, 23, 42] }, footStyles: { fillColor: [226, 232, 240], textColor: 15 }, columnStyles: Object.fromEntries((d.right ?? []).map((i) => [i, { halign: "right" as const }])),
      didParseCell: (c) => { if (d.right?.includes(c.column.index)) c.cell.styles.halign = "right"; }, didDrawPage: (p) => { pdf.setFontSize(8).setTextColor(120).text(`Page ${p.pageNumber}`, w - 14, pdf.internal.pageSize.getHeight() - 8, { align: "right" }); } });
    pdf.save(name);
  }
  void logExport(`${name}: ${d.rows.length} rows`);
}
export async function exportTrips(f: Filters, format: Format, s: Settings, ids: number[] | undefined, progress: (done: number, total: number) => void) {
  const trips = await fetchTrips(f, ids, progress);
  if (format === "pdf") return writeDoc(tripDoc(trips, "Trips", `${trips.length} trips`), "pdf", s);
  const rows = trips.map(exportRow), name = `trips-${new Date().toISOString().slice(0, 10)}.${format}`;
  if (format === "csv") save(toCsv(EXPORT_HEADERS, rows), "text/csv;charset=utf-8", name);
  else { const { default: X } = await import("exceljs/dist/exceljs.min.js"); save(await buildWorkbook(new X.Workbook(), EXPORT_HEADERS, rows).xlsx.writeBuffer() as ArrayBuffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name); }
  void logExport(`${name}: ${rows.length} trips`);
}
export const tripDoc = (t: Trip[], title: string, sub: string): Doc => ({ title, sub, headers: ["S.No", "Date", "Vehicle", "From", "To", "LLR no", "Type", "Amount"], right: [7],
  rows: t.map((x) => [x.s_no, new Date(x.trip_date + "T00:00:00Z"), x.vehicle_no, x.from_location, x.to_location, x.llr_no, x.vehicle_type, x.amount]), footer: ["Total", null, `${t.length} trips`, null, null, null, null, t.reduce((a, x) => a + Number(x.amount ?? 0), 0)] });
