"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "@/lib/nav";
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { forgotPassword, register, resetPassword, signIn } from "@/app/actions";
import { supabase } from "@/lib/api";
import type { Result } from "@/lib/types";
import { Button, Field, Input, Password } from "./ui";

function useSubmit(fn: (d: Record<string, string>) => Promise<Result>, done: () => void) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true); setError("");
    const r = await fn(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>).catch(() => ({ ok: false as const, error: "Could not reach the server. Check your connection." }));
    if (r.ok) done(); else { setError(r.error); setBusy(false); }
  };
  return { submit, busy, alert: error && <p role="alert" className="rounded-lg border border-bad/40 px-3 py-2 text-bad">{error}</p> };
}
const Head = ({ title, children }: { title: string; children?: ReactNode }) => <><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{children && <p className="mb-6 mt-1.5 text-soft">{children}</p>}</>;
const Note = ({ children }: { children: ReactNode }) => <p role="status" className="mb-4 rounded-lg border border-ok/40 px-3 py-2 text-ok">{children}</p>;
const rules = "At least 10 characters, with letters and a number.";
const link = "font-medium text-link underline-offset-4 hover:underline";

export type PublicSettings = { business_name: string; registration_mode: string };
export const SettingsContext = createContext<PublicSettings>({ business_name: "", registration_mode: "approval" });
export function LoginForm() {
  const router = useRouter(), q = useSearchParams(), n = q.get("next") ?? "";
  // only paths inside this site, so a crafted link cannot send someone elsewhere after signing in
  const next = /^\/(?![/\\])[^\s\\]*$/.test(n) ? n : "/dashboard";
  const note = q.has("confirmed") ? "Your email is confirmed. You can sign in now." : q.has("idle") ? "You were signed out after a period of no activity." : q.has("expired") ? "That link has expired. If you already confirmed your email, sign in." : "";
  useEffect(() => { void supabase().auth.getSession().then(({ data }) => { if (data.session) router.replace(next); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { submit, busy, alert } = useSubmit((d) => signIn({ email: d.email, password: d.password, remember: d.remember === "on" }), () => router.replace(next));
  return <><Head title="Sign in">Use the email your account was approved with.</Head>{note && <Note>{note}</Note>}
    <form onSubmit={submit} className="space-y-4">{alert}
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required />}</Field>
      <Field label="Password">{(p) => <Password {...p} name="password" autoComplete="current-password" required />}</Field>
      <div className="flex items-center justify-between"><label className="flex items-center gap-2"><input type="checkbox" name="remember" defaultChecked className="size-4 accent-primary" />Keep me signed in</label><Link href="/forgot-password" className={link}>Forgot password?</Link></div>
      <Button type="submit" variant="primary" busy={busy} className="w-full">Sign in</Button>
    </form><p className="mt-6 text-soft">No account? <Link href="/register" className={link}>Register</Link></p></>;
}
export function RegisterForm() {
  const mode = useContext(SettingsContext).registration_mode;
  const [done, setDone] = useState(false);
  const { submit, busy, alert } = useSubmit((d) => register({ full_name: d.full_name, email: d.email, password: d.password }), () => setDone(true));
  if (done) return <><Head title="Check your email">We sent you a link to confirm your address. {mode === "approval" && "After that, an admin has to approve your account before you can see any trips."}</Head><Link href="/login" className={link}>Back to sign in</Link></>;
  return <><Head title="Create an account">{mode === "invite" ? "Registration is by invitation. Use the email address that was invited." : mode === "approval" ? "An admin approves each new account before it can see any trips." : "You can start after confirming your email."}</Head>
    <form onSubmit={submit} className="space-y-4">{alert}
      <Field label="Full name">{(p) => <Input {...p} name="full_name" autoComplete="name" required maxLength={80} />}</Field>
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required />}</Field>
      <Field label="Password" hint={rules}>{(p) => <Password {...p} name="password" autoComplete="new-password" required />}</Field>
      <Button type="submit" variant="primary" busy={busy} className="w-full">Create account</Button>
    </form><p className="mt-6 text-soft">Already registered? <Link href="/login" className={link}>Sign in</Link></p></>;
}
export function ForgotForm() {
  const expired = useSearchParams().has("expired");
  const [done, setDone] = useState(false);
  const { submit, busy, alert } = useSubmit((d) => forgotPassword(d.email), () => setDone(true));
  if (done) return <><Head title="Check your email">If that address has an account, a reset link is on its way.</Head><Link href="/login" className={link}>Back to sign in</Link></>;
  return <><Head title="Reset your password">We will email you a link to choose a new one.</Head>
    <form onSubmit={submit} className="space-y-4">{alert}{expired && <p role="alert" className="rounded-lg border border-bad/40 px-3 py-2 text-bad">That link has expired or was already used. Request a new one.</p>}
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required />}</Field>
      <Button type="submit" variant="primary" busy={busy} className="w-full">Send reset link</Button>
    </form><p className="mt-6"><Link href="/login" className={link}>Back to sign in</Link></p></>;
}
export function ResetForm() {
  const router = useRouter();
  const { submit, busy, alert } = useSubmit((d) => resetPassword(d.password), () => router.replace("/dashboard"));
  return <><Head title="Choose a new password">You will stay signed in on this device.</Head><form onSubmit={submit} className="space-y-4">{alert}<Field label="New password" hint={rules}>{(p) => <Password {...p} name="password" autoComplete="new-password" required />}</Field><Button type="submit" variant="primary" busy={busy} className="w-full">Save password</Button></form></>;
}
