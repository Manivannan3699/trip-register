import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Pool } from "pg";
// @ts-expect-error plain JavaScript helper
import { asUser, freshDatabase, rpc } from "../local/db.mjs";
let db: Pool; const U: Record<string, string> = {};
const call = (who: string, fn: string, args = {}) => rpc(db, U[who] ?? null, fn, args);
const sql = (who: string, q: string, v: unknown[] = []) => asUser(db, U[who] ?? null, (c: { query: (q: string, v: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number }> }) => c.query(q, v));
const signup = async (name: string) => { U[name] = (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${name}@test.local`, { full_name: name, role: "super_admin" }])).rows[0].id; };
const trip = { trip_date: "2026-05-01", vehicle_no: "V1", from_location: "A", to_location: "B", llr_no: "10", vehicle_type: "20-FT", amount: 2300, company: "X" };

beforeAll(async () => {
  db = await freshDatabase("trip_unit");
  for (const n of ["boss", "admin", "editor", "viewer", "waiting"]) await signup(n);
  await db.query("select private.make_super_admin('boss@test.local')");
  for (const n of ["admin", "editor", "viewer"]) await call("boss", "update_user", { p_id: U[n], p_role: n, p_status: "active" });
  for (const [k, v] of [["vehicles", "V1"], ["vehicles", "V2"], ["locations", "A"], ["locations", "B"], ["companies", "X"], ["companies", "XX"], ["vehicle_types", "20-FT"]]) await call("admin", "list_action", { p_kind: k, p_action: "add", p_name: v });
});
afterAll(() => db.end());

describe("accounts", () => {
  test("new accounts wait for approval and see nothing, whatever they claim at sign-up", async () => {
    expect(await call("waiting", "me")).toMatchObject({ status: "pending", role: "viewer", permissions: [] });
    for (const t of ["trips", "vehicles", "audit_logs", "application_settings", "import_jobs", "role_permissions"]) expect((await sql("waiting", `select * from public.${t}`)).rows).toEqual([]);
    await expect(call("waiting", "save_trip", { p_id: null, p_version: null, p: trip })).rejects.toThrow();
  });
  test("visitors who are not signed in can only read the public settings", async () => {
    expect(await call("nobody", "public_settings")).toEqual({ business_name: "Trip Register", registration_mode: "approval" });
    for (const f of ["me", "get_lists", "data_quality"]) await expect(call("nobody", f)).rejects.toThrow("permission denied");
    await expect(sql("nobody", "select * from public.trips")).rejects.toThrow("permission denied");
  });
  test("every function is closed to visitors except public_settings", async () => {
    const r = await db.query("select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')");
    expect(r.rows.map((x) => x.proname)).toEqual(["public_settings"]);
  });
  test("admins cannot touch admins or promote; nobody can promote themselves; last super admin is kept", async () => {
    await expect(call("admin", "update_user", { p_id: U.editor, p_role: "admin", p_status: "active" })).rejects.toThrow("Only a super admin");
    await expect(call("admin", "update_user", { p_id: U.boss, p_role: "viewer", p_status: "disabled" })).rejects.toThrow("Only a super admin");
    await expect(call("editor", "update_user", { p_id: U.editor, p_role: "editor", p_status: "active" })).rejects.toThrow("permission");
    await expect(sql("editor", "update public.profiles set role = 'super_admin'")).rejects.toThrow("permission denied");
    await expect(sql("editor", "insert into public.role_permissions values ('editor', 'users.manage')")).rejects.toThrow("permission denied");
    await expect(sql("editor", "select private.make_super_admin('editor@test.local')")).rejects.toThrow("permission denied");
    await expect(call("boss", "update_user", { p_id: U.boss, p_role: "viewer", p_status: "active" })).rejects.toThrow("only super admin");
  });
  test("disabling an account cuts it off at once", async () => {
    await call("admin", "update_user", { p_id: U.viewer, p_role: "viewer", p_status: "disabled" });
    expect((await sql("viewer", "select * from public.companies")).rows).toEqual([]);
    await call("admin", "update_user", { p_id: U.viewer, p_role: "viewer", p_status: "active" });
    expect((await sql("viewer", "select * from public.companies")).rows.length).toBe(2);
  });
  test("registration modes: invitation only, and email verification", async () => {
    const s = { business_name: "T", registration_mode: "invite", date_format: "dd-MM-yyyy", time_zone: "Asia/Kolkata", idle_minutes: 60 };
    await expect(call("admin", "save_settings", { p: s })).rejects.toThrow("permission");
    await call("boss", "save_settings", { p: s });
    await expect(signup("stranger")).rejects.toThrow("invitation only");
    await call("admin", "invite_user", { p_email: "Guest@test.local", p_role: "editor" });
    await expect(call("admin", "invite_user", { p_email: "x@test.local", p_role: "super_admin" })).rejects.toThrow("Only a super admin");
    await signup("guest"); expect(await call("guest", "me")).toMatchObject({ status: "active", role: "editor" });
    await call("boss", "save_settings", { p: { ...s, registration_mode: "verified" } });
    await signup("open"); expect(await call("open", "me")).toMatchObject({ status: "active", role: "viewer" });
    await call("boss", "save_settings", { p: { ...s, registration_mode: "approval" } });
  });
});

describe("trips", () => {
  let id: number;
  test("create numbers the trip, records who did it, and warns about a duplicate", async () => {
    const r = await call("editor", "save_trip", { p_id: null, p_version: null, p: { ...trip, s_no: 999, created_by: U.boss } });
    id = r.trip.id; expect(r.trip).toMatchObject({ s_no: 1, version: 1, created_by: "editor", amount: 2300 });
    expect(await call("editor", "save_trip", { p_id: null, p_version: null, p: trip })).toEqual({ duplicate: 1 });
    await expect(call("viewer", "save_trip", { p_id: null, p_version: null, p: { ...trip, llr_no: "77" } })).rejects.toThrow("row-level security");
    await expect(call("editor", "save_trip", { p_id: null, p_version: null, p: { ...trip, llr_no: "78", company: "Nope" } })).rejects.toThrow("foreign key");
  });
  test("two people editing: the second is told, not overwritten", async () => {
    expect((await call("editor", "save_trip", { p_id: id, p_version: 1, p: { amount: 2500 } })).trip).toMatchObject({ version: 2, amount: 2500, company: "X" });
    expect((await call("admin", "save_trip", { p_id: id, p_version: 1, p: { amount: 9 } })).conflict).toMatchObject({ version: 2, amount: 2500, updated_by: "editor" });
    await expect(call("viewer", "save_trip", { p_id: id, p_version: 2, p: { amount: 1 } })).rejects.toThrow("permission");
  });
  test("two saves at the same moment: exactly one wins", async () => {
    const r = await Promise.all([1, 2, 3, 4].map((n) => call("editor", "save_trip", { p_id: id, p_version: 2, p: { amount: 3000 + n } })));
    expect(r.filter((x: Record<string, unknown>) => x.trip).length).toBe(1); expect(r.filter((x: Record<string, unknown>) => x.conflict).length).toBe(3);
  });
  test("editors cannot delete, even by going straight to the table; nobody can delete for good", async () => {
    await expect(call("editor", "bulk_trips", { p_ids: [id], p_action: "delete" })).rejects.toThrow("permission");
    await expect(sql("editor", "update public.trips set deleted_at = now() where id = $1", [id])).rejects.toThrow("permission");
    await expect(sql("boss", "delete from public.trips")).rejects.toThrow("permission denied");
  });
  test("edit-own limits editors to their own trips", async () => {
    await call("boss", "set_permission", { p_role: "editor", p_permission: "trips.edit", p_on: false });
    const r = await call("admin", "save_trip", { p_id: null, p_version: null, p: { ...trip, llr_no: "20", vehicle_no: "V2" } });
    await expect(call("editor", "save_trip", { p_id: r.trip.id, p_version: 1, p: { amount: 1 } })).rejects.toThrow("permission");
    expect(await call("editor", "bulk_trips", { p_ids: [r.trip.id, id], p_action: "update", p: { amount: 4000 } })).toBe(1);
    await call("boss", "set_permission", { p_role: "editor", p_permission: "trips.edit", p_on: true });
  });
  test("delete hides, restore brings back, history shows both", async () => {
    await call("admin", "bulk_trips", { p_ids: [id], p_action: "delete" });
    expect((await call("editor", "list_trips", { p: { deleted: true } })).total).toBe(0);
    expect((await call("admin", "list_trips", { p: { deleted: true } })).total).toBe(1);
    await call("admin", "bulk_trips", { p_ids: [id], p_action: "restore" });
    expect((await call("viewer", "get_trip", { p_id: id })).history.map((h: { action: string }) => h.action)).toEqual(["RESTORE", "DELETE", "UPDATE", "UPDATE", "UPDATE", "CREATE"]);
  });
  test("search and filters treat odd characters as plain text", async () => {
    const n = async (p: object) => (await call("viewer", "list_trips", { p })).total;
    expect(await n({ q: "v2" })).toBe(1); expect(await n({ q: "%" })).toBe(0); expect(await n({ q: "'; drop table public.trips; --" })).toBe(0);
    expect(await n({ company: "x' or '1'='1" })).toBe(0); expect(await n({ start: "2026-05-01", end: "2026-05-01", company: "X" })).toBe(2);
    expect(await n({ sort: [{ id: "amount; drop table x", desc: true }] })).toBe(2);
    await expect(call("viewer", "export_trips", { p: {} })).rejects.toThrow("permission");
  });
  test("everything is counted unless a group is left out", async () => {
    const mk = (llr_no: string, x: object) => call("admin", "save_trip", { p_id: null, p_version: null, p: { ...trip, trip_date: "2025-01-01", llr_no, ...x } });
    await mk("a1", { amount: 100 }); await mk("a2", { amount: 50, crossed_out: true }); await mk("a3", { amount: null, amount_note: "toll. 300" });
    const p = { start: "2025-01-01", end: "2025-01-01" };
    expect(await call("viewer", "list_trips", { p })).toMatchObject({ total: 3, amount: 150 });
    expect(await call("viewer", "list_trips", { p: { ...p, without: "crossed_out" } })).toMatchObject({ total: 2, amount: 100 });
    expect((await call("viewer", "dashboard", { p: { ...p, without: "amount_text" } })).period).toMatchObject({ total: 2, amount: 150 });
    expect((await call("viewer", "trip_report", { p: { ...p, without: "crossed_out" }, p_group: "month" }))[0]).toMatchObject({ trips: 2, amount: 100 });
  });
  test("merging a spelling moves the trips, deleted ones included", async () => {
    const r = await call("admin", "save_trip", { p_id: null, p_version: null, p: { ...trip, llr_no: "30", company: "XX" } });
    await call("admin", "bulk_trips", { p_ids: [r.trip.id], p_action: "delete" });
    await expect(call("editor", "list_action", { p_kind: "companies", p_action: "merge", p_name: "XX", p_target: "X" })).rejects.toThrow("permission");
    await expect(call("admin", "list_action", { p_kind: "companies", p_action: "delete", p_name: "XX" })).rejects.toThrow("still use this");
    expect(await call("admin", "list_action", { p_kind: "companies", p_action: "merge", p_name: "XX", p_target: "X" })).toBe(1);
    expect((await sql("admin", "select name from public.companies")).rows).toEqual([{ name: "X" }]);
  });
});

test("oversized text and absurd dates are refused by the database itself", async () => {
  await expect(call("editor", "save_trip", { p_id: null, p_version: null, p: { ...trip, llr_no: "9".repeat(3000) } })).rejects.toThrow("trips_text_size");
  await expect(call("editor", "save_trip", { p_id: null, p_version: null, p: { ...trip, trip_date: "1066-01-01", llr_no: "z" } })).rejects.toThrow("trips_date_range");
});
describe("audit log and personal data", () => {
  test("nobody can change or forge the audit log", async () => {
    await expect(sql("boss", "delete from public.audit_logs")).rejects.toThrow("permission denied");
    await expect(db.query("update public.audit_logs set summary = 'x'")).rejects.toThrow("cannot be changed");
    await expect(call("editor", "log_event", { p_action: "DELETE", p_summary: "fake" })).rejects.toThrow("Unknown event");
    await call("editor", "log_event", { p_action: "LOGIN" });
    expect((await call("editor", "list_audit", { p: { action: "PERMISSION CHANGE" } })).total).toBe(0);
    expect((await call("admin", "list_audit", { p: { action: "PERMISSION CHANGE" } })).total).toBeGreaterThan(5);
  });
  test("saved views and notifications are private", async () => {
    await call("editor", "save_filter", { p_name: "mine", p_query: "company=X" });
    expect(await call("boss", "saved_filters_list")).toEqual([]); expect((await call("editor", "saved_filters_list")).length).toBe(1);
    expect((await call("viewer", "my_notifications")).every((n: { title: string }) => n.title === "Your account is approved")).toBe(true);
  });
});

describe("import", () => {
  const rows = [{ row: 7, s_no: 501, ...trip, llr_no: "501" }, { row: 8, s_no: 502, ...trip, llr_no: "502", company: "New Co " }, { row: 9, s_no: 503, ...trip, trip_date: "2026-13-40" }, { row: 10, s_no: null, ...trip, llr_no: "504" }];
  const run = async (mode: string, data: object[]) => { const j = await call("admin", "start_import", { p_file: "t.xlsx", p_mode: mode, p_total: data.length }); const r = await call("admin", "import_batch", { p_job: j, p_rows: data }); await call("admin", "finish_import", { p_job: j, p_ok: true }); return { ...r, job: j }; };
  test("only importers can import", async () => { await expect(call("editor", "start_import", { p_file: "t", p_mode: "skip", p_total: 1 })).rejects.toThrow("permission"); });
  test("a bad row is reported and the good ones still go in", async () => {
    const r = await run("skip", rows);
    expect(r).toMatchObject({ inserted: 3, skipped: 0, renumbered: [{ row: 10, was: null, now: 503 }] }); expect(r.failed).toMatchObject([{ row: 9 }]);
  });
  test("importing the same file again adds nothing", async () => { expect(await run("skip", rows)).toMatchObject({ inserted: 0, skipped: 3 }); });
  test("update changes only what differs; a reused number never overwrites a different trip", async () => {
    const r = await run("update", [{ ...rows[0], amount: 9999 }, rows[1], { row: 11, s_no: 501, ...trip, trip_date: "2026-06-06", llr_no: "900" }]);
    expect(r).toMatchObject({ updated: 1, skipped: 1, inserted: 1, renumbered: [{ row: 11, was: 501, now: 504 }] });
    expect((await call("admin", "list_trips", { p: { llr_no: "501" } })).rows[0]).toMatchObject({ amount: 9999, s_no: 501 });
    expect(await call("admin", "undo_import", { p_job: r.job })).toBe(1);
  });
});
