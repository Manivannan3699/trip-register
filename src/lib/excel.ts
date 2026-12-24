import type { Cell, CellValue, Workbook } from "exceljs";
import { CALCULATED, FIELDS, normal, type FieldKey, type Trip } from "./fields";

export type RawCell = { v: string | number | Date | null; struck: boolean };
export type Sheet = { name: string; headerRow: number; headers: string[]; rows: { row: number; cells: RawCell[] }[] };
export type Target = FieldKey | "note" | "ignore";
export type ImportRow = { row: number; s_no: number | null; trip_date: string; crossed_out: boolean } & Partial<Record<Exclude<FieldKey, "s_no" | "trip_date" | "amount">, string | null>> & { amount: number | null };
export type Problem = { row: number; column: string; level: "error" | "warning"; message: string; value: string };
export const MAX_FILE_MB = 15;

const colName = (i: number): string => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const has = (v: RawCell["v"]) => v !== null && String(v).trim() !== "";

function plain(value: CellValue): RawCell["v"] {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || value instanceof Date) return value;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if ("richText" in value) return value.richText.map((r) => r.text).join("");
  if ("formula" in value || "sharedFormula" in value) return plain((value as { result?: CellValue }).result ?? null);
  if ("hyperlink" in value) return plain(value.text as CellValue);
  return null; // error values such as #REF!
}

/** The header is the row, among the first 30, that names the most known columns. */
function findHeader(rows: { row: number; cells: RawCell[] }[]) {
  const known = new Set([...FIELDS.flatMap((f) => f.match), ...CALCULATED]);
  let best = 0, score = 0;
  rows.slice(0, 30).forEach((r, i) => {
    const s = r.cells.filter((c) => typeof c.v === "string" && known.has(normal(c.v))).length;
    if (s > score) { score = s; best = i; }
  });
  return best;
}

function toSheet(name: string, all: Sheet["rows"]): Sheet | null {
  if (all.length < 2) return null;
  const h = findHeader(all);
  const width = Math.max(...all.map((r) => r.cells.length));
  const headers = Array.from({ length: width }, (_, i) => { const v = all[h].cells[i]?.v; return typeof v === "string" ? v.trim() : ""; });
  return { name, headerRow: all[h].row, headers, rows: all.slice(h + 1) };
}

export function parseCsv(text: string): string[][] {
  const out: string[][] = [[]]; let cur = "", quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { out[out.length - 1].push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; out[out.length - 1].push(cur); cur = ""; out.push([]); }
    else cur += c;
  }
  out[out.length - 1].push(cur);
  return out;
}

export async function readFile(name: string, data: ArrayBuffer, newWorkbook: () => Workbook): Promise<Sheet[]> {
  const bytes = new Uint8Array(data.slice(0, 4));
  if (/\.csv$/i.test(name)) {
    const rows = parseCsv(new TextDecoder().decode(data)).map((r, i) => ({ row: i + 1, cells: r.map((v) => ({ v: v === "" ? null : v, struck: false })) })).filter((r) => r.cells.some((c) => has(c.v)));
    const s = toSheet(name, rows);
    return s ? [s] : [];
  }
  // Check the file itself, not just its name: .xlsx is a zip ("PK"), old .xls starts D0 CF
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("This is an old .xls file or has a password. In Excel choose Save As → Excel Workbook (.xlsx), then try again.");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error("This is not an Excel (.xlsx) or CSV file.");
  const wb = newWorkbook();
  await wb.xlsx.load(data);
  return wb.worksheets.flatMap((ws) => {
    const rows: Sheet["rows"] = [];
    ws.eachRow((r, n) => {
      const cells: RawCell[] = [];
      r.eachCell({ includeEmpty: true }, (c: Cell, i) => { cells[i - 1] = { v: plain(c.value), struck: c.value != null && !!c.font?.strike }; });
      if (cells.some((c) => c && has(c.v))) rows.push({ row: n, cells: Array.from(cells, (c) => c ?? { v: null, struck: false }) });
    });
    return toSheet(ws.name, rows) ?? [];
  });
}

export function autoMap(headers: string[]): Target[] {
  const taken = new Set<string>();
  return headers.map((h) => {
    const n = normal(h);
    if (CALCULATED.includes(n)) return "ignore";
    const f = FIELDS.find((x) => x.match.includes(n) && !taken.has(x.key));
    if (f) { taken.add(f.key); return f.key; }
    return "note"; // unlabelled or unknown columns are kept in Notes, never dropped silently
  });
}

const iso = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y >= 1990 && y <= 2100 ? t.toISOString().slice(0, 10) : null;
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Day comes before month, as in the workbook. */
export function toDate(v: RawCell["v"]): string | null {
  if (v instanceof Date) return iso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === "number") return v > 32000 && v < 74000 ? toDate(new Date(Math.round((v - 25569) * 864e5))) : null;
  const s = (v ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/. ](\d{1,2}|[A-Za-z]{3,9})[-/. ](\d{4}|\d{2})$/);
  if (!m) return null;
  const mon = /^\d/.test(m[2]) ? +m[2] : MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], mon, +m[1]);
}
const text = (v: RawCell["v"]) => (v instanceof Date ? toDate(v)?.split("-").reverse().join("-") ?? "" : String(v ?? "").trim());

export function convert(sheet: Sheet, map: Target[], today: string) {
  const at = (k: Target) => map.indexOf(k);
  const cols = Object.fromEntries(FIELDS.map((f) => [f.key, at(f.key)])) as Record<FieldKey, number>;
  const rows: ImportRow[] = [], problems: Problem[] = [];
  let blank = 0;
  const numbers = new Set<number>(), trips = new Map<string, number>();
  for (const { row, cells } of sheet.rows) {
    const get = (k: FieldKey) => (cols[k] < 0 ? null : cells[cols[k]]?.v ?? null);
    const flag = (k: FieldKey, level: Problem["level"], message: string) => problems.push({ row, column: FIELDS.find((f) => f.key === k)!.label, level, message, value: text(get(k)) });
    const notes = map.flatMap((t, i) => (t === "note" && has(cells[i]?.v ?? null) ? [`${sheet.headers[i] || `Column ${colName(i)}`}: ${text(cells[i].v)}`] : []));
    const own = text(get("extra_notes"));
    const extra = [own, ...notes].filter(Boolean).join(" | ");
    // The workbook has thousands of rows that are numbered in advance but hold no trip
    if (!(["vehicle_no", "from_location", "to_location", "llr_no", "vehicles_diesel", "amount", "amount_note", "company"] as const).some((k) => has(get(k))) && !extra) { blank++; continue; }
    const date = toDate(get("trip_date"));
    if (!date) { flag("trip_date", "error", has(get("trip_date")) ? "This is not a date we can read" : "Date is missing"); continue; }
    if (date > today) flag("trip_date", "warning", "Date is in the future");
    const n = Number(text(get("s_no")) || NaN);
    const s_no = Number.isInteger(n) && n > 0 && n < 1e9 ? n : null;
    if (s_no && numbers.has(s_no)) flag("s_no", "warning", "S.No is used twice in this file; the second trip gets a new number");
    if (!s_no) flag("s_no", "warning", "No S.No; the trip gets the next free number");
    const amt = text(get("amount")).replace(/,/g, ""), num = amt !== "" && /^\d+(\.\d+)?$/.test(amt) ? Number(amt) : null;
    if (amt !== "" && num === null) flag("amount", "warning", "Text in Amount; kept as an amount note and not counted in totals");
    if (num !== null && num >= 1e10) { flag("amount", "error", "Amount is too large"); continue; }
    for (const f of FIELDS) if (f.required && f.key !== "trip_date" && !has(get(f.key))) flag(f.key, "warning", `${f.label} is blank`);
    const r: ImportRow = {
      row, s_no: s_no && !numbers.has(s_no) ? s_no : null, trip_date: date, amount: num,
      amount_note: [num === null ? text(get("amount")) : "", text(get("amount_note"))].filter(Boolean).join(" | ") || null,
      extra_notes: extra || null, crossed_out: [cols.amount, cols.vehicle_type].some((i) => i >= 0 && !!cells[i]?.struck),
    };
    for (const k of ["vehicle_no", "from_location", "to_location", "llr_no", "vehicles_diesel", "vehicle_type", "company"] as const) r[k] = text(get(k)) || null;
    if (s_no) numbers.add(s_no);
    if (r.llr_no) {
      const key = [date, r.vehicle_no, r.from_location, r.to_location, r.llr_no].join("|"), first = trips.get(key);
      if (first) flag("llr_no", "warning", `Same trip as row ${first}; both are kept so you can check them`); else trips.set(key, row);
    }
    rows.push(r);
  }
  // Numbered trips go first so a trip without a number can never take one that is still coming
  rows.sort((a, b) => Number(a.s_no === null) - Number(b.s_no === null) || a.row - b.row);
  return { rows, problems, blank };
}

const month = (d: string) => new Date(d + "T00:00:00Z").toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
export const EXPORT_HEADERS = [...FIELDS.map((f) => f.excel), "Month", "Year"];
export const exportRow = (t: Trip) => [...FIELDS.map((f) => (f.key === "trip_date" ? new Date(t.trip_date + "T00:00:00Z") : t[f.key])), month(t.trip_date), Number(t.trip_date.slice(0, 4))];

export function buildWorkbook(wb: Workbook, headers: string[], rows: (string | number | Date | null)[][], name = "MAIN") {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(headers).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } }; });
  for (const r of rows) ws.addRow(r);
  headers.forEach((h, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.min(32, Math.max(h.length + 3, ...rows.slice(0, 200).map((r) => (r[i] instanceof Date ? 12 : String(r[i] ?? "").length + 2))));
    if (rows.some((r) => r[i] instanceof Date)) col.numFmt = "dd-mm-yyyy";
  });
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } };
  return wb;
}
/** A leading = + - @ would run as a formula when the CSV is opened in Excel, so text like that gets a quote in front. */
export const toCsv = (headers: string[], rows: (string | number | Date | null)[][]) => "\uFEFF" + [headers, ...rows].map((r) => r.map((v) => {
  const s = v instanceof Date ? toDate(v)! : typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(",")).join("\r\n");
