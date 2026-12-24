"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rpc, UserError } from "@/lib/server";
import { supabase } from "@/lib/supabase/server";
import { REMEMBER } from "@/lib/supabase/cookies";
import { filterSchema, importRowSchema, passwordSchema, patchSchema, toQuery, tripSchema, type Filters, type TripForm } from "@/lib/schemas";
import type { Trip } from "@/lib/fields";
import type { ReportRow, Result, TripPage } from "@/lib/types";

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await fn() }; }
  catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0].message };
    console.error(e);
    return { ok: false, error: "Something went wrong and nothing was saved. Please try again." };
  }
}
const email = z.email("Enter a valid email address").max(200).transform((v) => v.toLowerCase());
async function origin() {
  const h = await headers(), host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
}

// ---------------------------------------------------------------- account
export async function signIn(i: { email: string; password: string; remember: boolean }) {
  return run(async () => {
    (await cookies()).set(REMEMBER, i.remember ? "1" : "0", { path: "/", sameSite: "lax", maxAge: i.remember ? 31536000 : undefined });
    const { error } = await (await supabase()).auth.signInWithPassword({ email: email.parse(i.email), password: z.string().min(1, "Enter your password").max(200).parse(i.password) });
    if (error?.code === "email_not_confirmed") throw new UserError("Open the link in your confirmation email first.");
    if (error?.status === 429) throw new UserError("Too many attempts. Wait a few minutes and try again.");
    if (error?.code === "invalid_credentials") throw new UserError("Email or password is incorrect.");
    if (error) throw error;
    await rpc("log_event", { p_action: "LOGIN" });
  });
}
export async function register(i: { full_name: string; email: string; password: string }) {
  return run(async () => {
    const full_name = z.string().trim().min(2, "Enter your name").max(80).parse(i.full_name);
    const { error } = await (await supabase()).auth.signUp({ email: email.parse(i.email), password: passwordSchema.parse(i.password), options: { data: { full_name }, emailRedirectTo: `${await origin()}/auth/confirm` } });
    if (error?.status === 429) throw new UserError("Too many sign-ups right now. Try again later.");
    if (error?.code === "weak_password") throw new UserError("Choose a stronger password.");
    if (error?.message.includes("Database error")) throw new UserError("Registration is by invitation only. Ask an admin to invite this email address.");
    if (error) throw error;
  });
}
export async function forgotPassword(value: string) {
  return run(async () => {
    const { error } = await (await supabase()).auth.resetPasswordForEmail(email.parse(value), { redirectTo: `${await origin()}/auth/confirm?next=/reset-password` });
    if (error?.status === 429) throw new UserError("Too many requests. Wait a few minutes and try again.");
    if (error) throw error;
  });
}
export async function resetPassword(password: string) {
  return run(async () => {
    const { error } = await (await supabase()).auth.updateUser({ password: passwordSchema.parse(password) });
    if (error?.code === "same_password") throw new UserError("Choose a password you have not used here before.");
    if (error) throw error;
    await rpc("log_event", { p_action: "PASSWORD CHANGE" });
  });
}
export async function changePassword(i: { address: string; current: string; next: string }) {
  return run(async () => {
    const { error } = await (await supabase()).auth.signInWithPassword({ email: i.address, password: i.current });
    if (error) throw new UserError("Your current password is incorrect.");
    const r = await resetPassword(i.next);
    if (!r.ok) throw new UserError(r.error);
  });
}
export async function signOut() {
  await rpc("log_event", { p_action: "LOGOUT" }).catch(() => {});
  await (await supabase()).auth.signOut({ scope: "local" });
  redirect("/login");
}
export const updateName = async (name: string) => run(() => rpc("update_my_name", { p_name: z.string().trim().min(2, "Enter your name").max(80).parse(name) }));

// ---------------------------------------------------------------- trips
export type SaveResult = { trip?: Trip; conflict?: Trip; duplicate?: number };
export async function saveTrip(i: { id: number | null; version: number | null; form: TripForm; allowDuplicate?: boolean }) {
  return run(() => {
    const f = tripSchema.parse(i.form);
    return rpc<SaveResult>("save_trip", { p_id: i.id, p_version: i.version, p: { ...f, amount: f.amount === "" ? null : Number(f.amount) }, p_allow_duplicate: !!i.allowDuplicate });
  });
}
export const patchTrip = async (id: number, version: number, patch: z.input<typeof patchSchema>) => run(() => rpc<SaveResult>("save_trip", { p_id: id, p_version: version, p: patchSchema.parse(patch), p_allow_duplicate: true }));
export const bulkTrips = async (ids: number[], action: "delete" | "restore" | "update", patch: z.input<typeof patchSchema> = {}) => run(() => rpc<number>("bulk_trips", { p_ids: z.array(z.number().int()).min(1).max(1000).parse(ids), p_action: action, p: patchSchema.parse(patch) }));
export const routeHint = async (from: string, to: string, vehicle: string) => run(() => rpc<{ company: string | null; amount: number | null; vehicle_type: string | null }>("route_hint", { p_from: from, p_to: to, p_vehicle: vehicle }));
export const exportPage = async (filters: Filters, page: number, ids?: number[]) => run(() => rpc<TripPage>("export_trips", { p: { ...toQuery(filterSchema.parse(filters)), page, size: 1000, ...(ids ? { ids } : {}) } }));
export const report = async (filters: Filters, group: string) => run(() => rpc<ReportRow[]>("trip_report", { p: toQuery(filterSchema.parse(filters)), p_group: group }));
export const logExport = async (summary: string) => run(() => rpc("log_event", { p_action: "EXPORT", p_summary: summary }));
export const saveFilter = async (name: string, query: string) => run(() => rpc("save_filter", { p_name: z.string().trim().min(1, "Give the view a name").max(60).parse(name), p_query: z.string().max(2000).parse(query) }));
export const deleteFilter = async (id: number) => run(() => rpc("delete_filter", { p_id: id }));

// ---------------------------------------------------------------- lists and import
export const listAction = async (kind: string, action: "add" | "toggle" | "delete" | "merge", name: string, target?: string) => run(() => rpc<number>("list_action", { p_kind: kind, p_action: action, p_name: name, p_target: target ?? null }));
export const startImport = async (file: string, mode: string, total: number) => run(() => rpc<string>("start_import", { p_file: file, p_mode: mode, p_total: total }));
export type BatchResult = { inserted: number; updated: number; skipped: number; renumbered: { row: number; was: number | null; now: number }[]; failed: { row: number; error: string }[] };
export const importBatch = async (job: string, rows: unknown[]) => run(() => rpc<BatchResult>("import_batch", { p_job: job, p_rows: z.array(importRowSchema).max(500).parse(rows) }));
export const finishImport = async (job: string, ok: boolean) => run(() => rpc("finish_import", { p_job: job, p_ok: ok }));
export const undoImport = async (job: string) => run(() => rpc<number>("undo_import", { p_job: job }));

// ---------------------------------------------------------------- admin
export const updateUser = async (id: string, role: string, status: string) => run(() => rpc("update_user", { p_id: id, p_role: role, p_status: status }));
export const inviteUser = async (address: string, role: string) => run(() => rpc("invite_user", { p_email: email.parse(address), p_role: role }));
export const cancelInvitation = async (address: string) => run(() => rpc("cancel_invitation", { p_email: address }));
export const setPermission = async (role: string, permission: string, on: boolean) => run(() => rpc("set_permission", { p_role: role, p_permission: permission, p_on: on }));
export const saveSettings = async (p: Record<string, unknown>) => run(() => rpc("save_settings", { p: z.object({
  business_name: z.string().trim().min(1, "Enter the business name").max(80), business_address: z.string().trim().max(300), business_phone: z.string().trim().max(40),
  registration_mode: z.enum(["invite", "verified", "approval"]), date_format: z.enum(["dd-MM-yyyy", "dd MMM yyyy", "yyyy-MM-dd", "MM/dd/yyyy"]), time_zone: z.string().max(60), idle_minutes: z.coerce.number().int().min(5, "Use 5 to 1440 minutes").max(1440, "Use 5 to 1440 minutes") }).parse(p) }));
export const markRead = async (id?: number) => run(() => rpc("mark_read", { p_id: id ?? null }));
