import { ProfileForms } from "@/components/account";
import { Card, PageHead } from "@/components/ui";
import { moment } from "@/lib/format";
import { requirePage, rpc } from "@/lib/server";
import { ROLES, type AuditRow } from "@/lib/types";
export const metadata = { title: "Profile" };
export default async function Page() {
  const me = await requirePage(), log = await rpc<{ rows: AuditRow[] }>("list_audit", { p: { user: me.id } });
  const mine = log.rows.filter((r) => r.entity === "account").slice(0, 12), word: Record<string, string> = { LOGIN: "Signed in", LOGOUT: "Signed out", EXPORT: "Exported", "PASSWORD CHANGE": "Changed password" };
  return <><PageHead title="Profile" sub={ROLES[me.role]} /><div className="grid gap-4 lg:grid-cols-2"><ProfileForms /><Card><h2 className="mb-2 font-semibold">Your recent account activity</h2><ul className="divide-y">{mine.map((r) => <li key={r.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate">{word[r.action] ?? r.action} {r.action === "EXPORT" && r.summary}</span><span className="shrink-0 text-[13px] text-soft">{moment(r.at, me.settings.time_zone)}</span></li>)}</ul></Card></div></>;
}
