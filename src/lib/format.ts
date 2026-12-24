import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...c: ClassValue[]) => twMerge(clsx(c));
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function day(iso: string | null | undefined, format = "dd-MM-yyyy") {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return format.replace("yyyy", y).replace("MMM", M[+m - 1]).replace("MM", m).replace("dd", d);
}
export const count = (n: number) => n.toLocaleString("en-IN");
export const money = (n: number | null | undefined) => (n == null ? "" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
export const moment = (iso: string | null, zone: string) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: zone, day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Never");
export function shift(iso: string, days: number) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export const monthStart = (iso: string) => iso.slice(0, 8) + "01";
export function presets(today: string): Record<string, { label: string; start: string; end: string }> {
  const lastEnd = shift(monthStart(today), -1);
  return {
    today: { label: "Today", start: today, end: today }, yesterday: { label: "Yesterday", start: shift(today, -1), end: shift(today, -1) },
    "7d": { label: "Last 7 days", start: shift(today, -6), end: today }, "30d": { label: "Last 30 days", start: shift(today, -29), end: today },
    month: { label: "This month", start: monthStart(today), end: today }, last: { label: "Last month", start: monthStart(lastEnd), end: lastEnd },
    year: { label: "This year", start: today.slice(0, 4) + "-01-01", end: today }, all: { label: "All dates", start: "", end: "" },
  };
}
export const period = (label: string, by: "day" | "month") => { const [y, m, d] = label.split("-"); return by === "day" ? `${+d} ${M[+m - 1]}` : `${M[+m - 1]} ${y.slice(2)}`; };
