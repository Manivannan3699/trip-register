"use client";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { changePassword, markRead, saveSettings, updateName } from "@/app/actions";
import { cn, day } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { useMe } from "./shell";
import { Button, Card, Field, Input, inputClass, Password, Select } from "./ui";
export function ProfileForms() {
  const me = useMe(), router = useRouter(), [name, setName] = useState(me.full_name), [cur, setCur] = useState(""), [next, setNext] = useState(""), [busy, setBusy] = useState("");
  return <div className="space-y-4"><Card><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy("name"); const r = await updateName(name); setBusy(""); if (r.ok) toast.success("Name saved"); else toast.error(r.error); router.refresh(); }}><Field label="Full name" hint={me.email}>{(p) => <Input {...p} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}</Field><Button type="submit" variant="primary" busy={busy === "name"} disabled={name === me.full_name}>Save name</Button></form></Card>
    <Card><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy("pw"); const r = await changePassword({ address: me.email, current: cur, next }); setBusy(""); if (r.ok) { toast.success("Password changed"); setCur(""); setNext(""); } else toast.error(r.error); }}><h2 className="font-semibold">Change password</h2><Field label="Current password">{(p) => <Password {...p} autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} />}</Field><Field label="New password" hint="At least 10 characters, with letters and a number.">{(p) => <Password {...p} autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />}</Field><Button type="submit" variant="primary" busy={busy === "pw"}>Change password</Button></form></Card></div>;
}
export function DisplaySettings({ rows }: { rows: string }) {
  const { theme, setTheme } = useTheme(), [ready, set] = useState(false), [n, setN] = useState(rows); useEffect(() => set(true), []);
  return <Card className="max-w-xl space-y-5"><fieldset><legend className="mb-2 font-medium">Appearance</legend><div className="flex gap-2">{[["system", "Same as device"], ["light", "Light"], ["dark", "Dark"]].map(([k, l]) => <Button key={k} aria-pressed={ready && theme === k} className={cn(ready && theme === k && "border-primary text-link")} onClick={() => setTheme(k)}>{l}</Button>)}</div></fieldset>
    <Field label="Trips per page" className="max-w-40">{(p) => <Select {...p} value={n} onChange={(e) => { setN(e.target.value); document.cookie = `rows=${e.target.value};path=/;max-age=31536000;samesite=lax`; toast.success("Saved for this device"); }}>{[25, 50, 100, 200].map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
    <div className="border-t pt-4"><h2 className="font-medium">Keyboard shortcuts</h2><p className="mt-1 text-soft"><kbd className="rounded border px-1.5">N</kbd> adds a trip, <kbd className="rounded border px-1.5">/</kbd> goes to search.</p></div></Card>;
}
export function MarkAll() { const router = useRouter(); return <Button onClick={async () => { await markRead(); router.refresh(); }}>Mark all as read</Button>; }
export function SystemSettings({ s }: { s: Settings }) {
  const router = useRouter(), [v, setV] = useState(s), [busy, setBusy] = useState(false), me = useMe();
  const f = (k: keyof Settings) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  return <form className="max-w-2xl space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await saveSettings(v); setBusy(false); if (r.ok) toast.success("Settings saved"); else toast.error(r.error); router.refresh(); }}>
    <Card className="grid gap-4 sm:grid-cols-2"><Field label="Business name" className="sm:col-span-2" hint="Shown in the menu, on the sign-in page and on reports.">{(p) => <Input {...p} {...f("business_name")} maxLength={80} />}</Field><Field label="Address" className="sm:col-span-2" hint="Printed on reports.">{(p) => <textarea {...p} {...f("business_address")} rows={2} maxLength={300} className={inputClass + " h-auto py-2"} />}</Field><Field label="Phone">{(p) => <Input {...p} {...f("business_phone")} maxLength={40} />}</Field></Card>
    <Card className="grid gap-4 sm:grid-cols-2"><Field label="Who can register" className="sm:col-span-2" hint="“After confirming their email” lets anyone with the link see your trips. Keep admin approval unless you are sure.">{(p) => <Select {...p} {...f("registration_mode")}><option value="approval">Anyone, but an admin approves each account</option><option value="invite">Only people an admin has invited</option><option value="verified">Anyone, after confirming their email</option></Select>}</Field><Field label="Sign out after no activity (minutes)">{(p) => <Input {...p} type="number" min={5} max={1440} {...f("idle_minutes")} />}</Field></Card>
    <Card className="grid gap-4 sm:grid-cols-2"><Field label="Date format">{(p) => <Select {...p} {...f("date_format")}>{["dd-MM-yyyy", "dd MMM yyyy", "yyyy-MM-dd", "MM/dd/yyyy"].map((x) => <option key={x} value={x}>{day(me.today, x)}</option>)}</Select>}</Field><Field label="Time zone" hint="Decides when “today” starts.">{(p) => <Input {...p} {...f("time_zone")} />}</Field></Card>
    <Button type="submit" variant="primary" busy={busy}>Save settings</Button></form>;
}
