import { moment } from "@/lib/format";
type Row = { id: number; at: string; actor: string; action: string; old: Record<string, unknown> | null; new: Record<string, unknown> | null };
const WORD: Record<string, string> = { CREATE: "added this trip", UPDATE: "changed", DELETE: "deleted this trip", RESTORE: "restored this trip" };
export const nice = (k: string) => k.replace(/_/g, " ").replace("no", "no").replace(/^./, (c) => c.toUpperCase());
export const show = (v: unknown) => (v === null || v === undefined || v === "" ? "blank" : String(v));
export function HistoryList({ rows, zone, imported }: { rows: Row[]; zone: string; imported: boolean }) {
  return <ol className="space-y-4">{rows.map((h) => <li key={h.id} className="border-l-2 border-line pl-3"><p><b className="font-medium">{h.actor}</b> {WORD[h.action] ?? h.action}</p>
    {h.action === "UPDATE" && <ul className="mt-1 space-y-0.5 text-[13px]">{Object.keys(h.new ?? {}).map((k) => <li key={k}><span className="text-soft">{nice(k)}:</span> {show(h.old?.[k])} → {show(h.new?.[k])}</li>)}</ul>}<p className="mt-0.5 text-[13px] text-soft">{moment(h.at, zone)}</p></li>)}{imported && <li className="border-l-2 border-line pl-3 text-soft">Imported from Excel</li>}</ol>;
}
