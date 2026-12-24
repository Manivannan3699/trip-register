import Link from "next/link";
import { nice, show } from "@/components/history";
import { Badge, Button, Card, Empty, Input, LinkButton, PageHead, Select } from "@/components/ui";
import { count, moment } from "@/lib/format";
import { filterSchema } from "@/lib/schemas";
import { requirePage, rpc } from "@/lib/server";
import type { AuditRow, User } from "@/lib/types";
export const metadata = { title: "Audit log" };
const ACTIONS = ["CREATE", "UPDATE", "DELETE", "RESTORE", "IMPORT", "EXPORT", "LOGIN", "LOGOUT", "PASSWORD CHANGE", "PERMISSION CHANGE", "INVITE", "LIST CHANGE", "SETTINGS CHANGE"];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requirePage("audit.view"), raw = await searchParams, f = filterSchema.parse(raw), action = ACTIONS.includes(raw.action) ? raw.action : "", page = f.page ?? 1;
  const [log, people] = await Promise.all([rpc<{ total: number; rows: AuditRow[] }>("list_audit", { p: { ...f, action, page } }), me.permissions.includes("users.manage") ? rpc<{ users: User[] }>("list_users") : { users: [] }]);
  const to = (n: number) => `/admin/audit-logs?${new URLSearchParams({ ...raw, page: String(n) })}`;
  return <><PageHead title="Audit log" sub="This log can be read but not edited or deleted, not even by a super admin." />
    <form className="mb-4 flex flex-wrap gap-2"><Select name="action" aria-label="Action" defaultValue={action} className="w-44"><option value="">All actions</option>{ACTIONS.map((a) => <option key={a} value={a}>{nice(a.toLowerCase())}</option>)}</Select>{people.users.length > 0 && <Select name="user" aria-label="Person" defaultValue={f.user ?? ""} className="w-44"><option value="">Everyone</option>{people.users.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}</Select>}<Input name="q" aria-label="Trip or name" placeholder="Trip 1234 or a name" defaultValue={f.q} className="w-44" /><Input type="date" name="start" aria-label="From date" defaultValue={f.start} className="w-36" /><Input type="date" name="end" aria-label="To date" defaultValue={f.end} className="w-36" /><Button type="submit" variant="primary">Show</Button></form>
    <Card className="p-0 md:p-0">{!log.rows.length ? <Empty title="Nothing matches" /> : <ul className="divide-y">{log.rows.map((r) => <li key={r.id} className="grid gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[11rem_9rem_1fr]"><span className="text-[13px] text-soft">{moment(r.at, me.settings.time_zone)}</span><span><Badge>{nice(r.action.toLowerCase())}</Badge></span><div className="min-w-0"><p className="break-words"><b className="font-medium">{r.actor_name}</b> {r.entity === "trips" && r.entity_id ? <Link className="text-link" href={`/records/${r.entity_id}`}>{r.summary}</Link> : r.summary}</p>{r.new_values && r.action !== "CREATE" && <p className="break-words text-[13px] text-soft">{Object.keys(r.new_values).map((k) => `${nice(k)}: ${show(r.old_values?.[k])} → ${show(r.new_values?.[k])}`).join("; ")}</p>}</div></li>)}</ul>}</Card>
    <div className="mt-3 flex items-center justify-between text-soft"><span className="num">{count(log.total)} entries</span><div className="flex gap-2">{page > 1 && <LinkButton href={to(page - 1)}>Newer</LinkButton>}{page * 50 < log.total && <LinkButton href={to(page + 1)}>Older</LinkButton>}</div></div></>;
}
