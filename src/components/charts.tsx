"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { count, money, period } from "@/lib/format";
import type { ReportRow } from "@/lib/types";
import { Card } from "./ui";

type By = "day" | "month";
const tip = { contentStyle: { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", fontSize: 13 }, itemStyle: { color: "var(--ink)" }, labelStyle: { color: "var(--soft)" }, isAnimationActive: false };
const axis = { stroke: "var(--soft)", tick: { fill: "var(--soft)", fontSize: 12 }, tickLine: false, axisLine: false } as const;
const lakh = (n: number) => (n >= 1e5 ? `${+(n / 1e5).toFixed(1)}L` : n >= 1000 ? `${n / 1000}k` : String(n));

function Frame({ title, rows, first, children }: { title: string; rows: ReportRow[]; first: string; children: React.ReactNode }) {
  const [table, set] = useState(false);
  return <Card><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{title}</h2><button type="button" onClick={() => set(!table)} className="min-h-9 text-[13px] font-medium text-link">{table ? "Show chart" : "Show table"}</button></div>
    {!rows.length ? <p className="py-16 text-center text-soft">No trips in this period.</p> : table ? <div className="max-h-72 overflow-auto"><table className="w-full"><thead className="sticky top-0 bg-card text-left text-soft"><tr><th className="py-1.5 font-medium">{first}</th><th className="text-right font-medium">Trips</th><th className="text-right font-medium">Amount</th></tr></thead><tbody>{rows.map((r) => <tr key={r.label} className="border-t"><td className="py-1.5">{r.label}</td><td className="text-right">{count(r.trips)}</td><td className="text-right">{money(r.amount)}</td></tr>)}</tbody></table></div> : children}</Card>;
}
export function TripsTrend({ rows, by, title = "Trips over time" }: { rows: ReportRow[]; by: By; title?: string }) {
  return <Frame title={title} rows={rows} first={by === "day" ? "Day" : "Month"}><ResponsiveContainer width="100%" height={260}><BarChart data={rows} margin={{ left: -18, right: 4, top: 4 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="label" tickFormatter={(l) => period(l, by)} {...axis} minTickGap={24} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} cursor={{ fill: "var(--hover)" }} labelFormatter={(l) => period(String(l), by)} formatter={(v) => [count(Number(v)), "Trips"]} /><Bar dataKey="trips" fill="var(--c1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} /></BarChart></ResponsiveContainer></Frame>;
}
export function AmountTrend({ rows, by }: { rows: ReportRow[]; by: By }) {
  return <Frame title="Amount over time" rows={rows} first={by === "day" ? "Day" : "Month"}><ResponsiveContainer width="100%" height={260}><LineChart data={rows} margin={{ left: -8, right: 12, top: 8 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="label" tickFormatter={(l) => period(l, by)} {...axis} minTickGap={24} /><YAxis tickFormatter={lakh} {...axis} /><Tooltip {...tip} cursor={{ stroke: "var(--soft)" }} labelFormatter={(l) => period(String(l), by)} formatter={(v) => [money(Number(v)), "Amount"]} /><Line dataKey="amount" stroke="var(--c1)" strokeWidth={2} dot={rows.length < 32 ? { r: 3, fill: "var(--c1)", strokeWidth: 0 } : false} activeDot={{ r: 5 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></Frame>;
}
export function Ranking({ rows, title, first, top = 8 }: { rows: ReportRow[]; title: string; first: string; top?: number }) {
  const data = rows.slice(0, top), max = Math.max(1, ...data.map((r) => r.trips));
  return <Frame title={title + (rows.length > top ? `, top ${top}` : "")} rows={rows} first={first}><ul className="space-y-2.5">{data.map((r) => <li key={r.label} title={`${r.label}: ${count(r.trips)} trips, ${money(r.amount)}`}><div className="mb-1 flex justify-between gap-3"><span className="truncate">{r.label}</span><span className="num shrink-0">{count(r.trips)}<span className="hidden text-soft sm:inline"> · {money(r.amount)}</span></span></div><div className="h-2 rounded-full bg-hover"><div className="h-2 rounded-full bg-[var(--c1)]" style={{ width: `${Math.max(1, (r.trips / max) * 100)}%` }} /></div></li>)}</ul></Frame>;
}
export function Share({ rows, title, first }: { rows: ReportRow[]; title: string; first: string }) {
  const total = rows.reduce((a, r) => a + r.trips, 0), head = rows.slice(0, 4), rest = rows.slice(4);
  const data = rest.length ? [...head, { label: "Others", trips: rest.reduce((a, r) => a + r.trips, 0), amount: 0, no_amount: 0 }] : head;
  return <Frame title={title} rows={rows} first={first}><div className="flex flex-col items-center gap-4 sm:flex-row"><div className="h-52 w-full sm:w-1/2"><ResponsiveContainer><PieChart><Tooltip {...tip} formatter={(v, n) => [`${count(Number(v))} trips`, n]} /><Pie data={data} dataKey="trips" nameKey="label" innerRadius="62%" outerRadius="95%" stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>{data.map((r, i) => <Cell key={r.label} fill={`var(--c${i + 1})`} />)}</Pie></PieChart></ResponsiveContainer></div>
    <ul className="w-full flex-1 space-y-1.5">{data.map((r, i) => <li key={r.label} className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: `var(--c${i + 1})` }} /><span className="truncate">{r.label}</span><span className="num ml-auto">{count(r.trips)} <span className="text-soft">({Math.round((r.trips / total) * 100)}%)</span></span></li>)}</ul></div></Frame>;
}
