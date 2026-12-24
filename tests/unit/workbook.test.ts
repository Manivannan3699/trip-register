// Runs a real workbook through the importer: WORKBOOK=/path/to/file.xlsx npm test
// The workbook itself must never be committed.
import { afterAll, expect, test } from "vitest";
import fs from "node:fs";
import ExcelJS from "exceljs";
import { autoMap, convert, readFile } from "@/lib/excel";
// @ts-expect-error plain JavaScript helper
import { freshDatabase, rpc } from "../local/db.mjs";
const file = process.env.WORKBOOK;
let db: { end: () => Promise<void>; query: (q: string) => Promise<{ rows: Record<string, string>[] }> } | undefined;
afterAll(() => db?.end());
test.skipIf(!file)("a real workbook imports completely, and importing it twice adds nothing", async () => {
  const b = fs.readFileSync(file!);
  const sheets = await readFile("w.xlsx", b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, () => new ExcelJS.Workbook());
  const s = sheets.sort((a, c) => c.rows.length - a.rows.length)[0];
  const r = convert(s, autoMap(s.headers), "2026-12-24");
  console.log(sheets.map((x) => x.name), autoMap(s.headers), { trips: r.rows.length, blank: r.blank, problems: r.problems.reduce<Record<string, number>>((o, p) => ({ ...o, [`${p.level} ${p.column}: ${p.message.replace(/\d+/g, "#")}`]: (o[`${p.level} ${p.column}: ${p.message.replace(/\d+/g, "#")}`] ?? 0) + 1 }), {}) });
  db = await freshDatabase("trip_workbook");
  const uid = (await db!.query("insert into auth.users (email) values ('a@b.c') returning id")).rows[0].id;
  await db!.query("select private.make_super_admin('a@b.c')");
  for (const round of [1, 2]) {
    const job = await rpc(db, uid, "start_import", { p_file: "w.xlsx", p_mode: "skip", p_total: r.rows.length });
    const sum = { inserted: 0, skipped: 0, renumbered: [] as unknown[], failed: [] as unknown[] }; const t = Date.now();
    for (let i = 0; i < r.rows.length; i += 250) { const x = await rpc(db, uid, "import_batch", { p_job: job, p_rows: r.rows.slice(i, i + 250) }); sum.inserted += x.inserted; sum.skipped += x.skipped; sum.renumbered.push(...x.renumbered); sum.failed.push(...x.failed); }
    await rpc(db, uid, "finish_import", { p_job: job, p_ok: true });
    console.log("round", round, `${Date.now() - t}ms`, JSON.stringify(sum));
    expect(sum.failed).toEqual([]); expect(sum.inserted + sum.skipped).toBe(r.rows.length); if (round === 2) expect(sum.inserted).toBe(0);
  }
  const total = await rpc(db, uid, "list_trips", { p: { size: 1 } });
  expect(total.total).toBe(r.rows.length); expect(Number(total.amount)).toBe(r.rows.reduce((a, x) => a + (x.amount ?? 0), 0));
  const struck = r.rows.filter((x) => x.crossed_out), left = await rpc(db, uid, "list_trips", { p: { size: 1, without: "crossed_out" } });
  expect(left.total).toBe(r.rows.length - struck.length); expect(Number(left.amount)).toBe(Number(total.amount) - struck.reduce((a, x) => a + (x.amount ?? 0), 0));
  console.log("without crossed out", left.total, left.amount);
  const t = Date.now(); console.log("totals", total.total, total.amount, JSON.stringify(await rpc(db, uid, "data_quality")), `${Date.now() - t}ms`);
  console.log(JSON.stringify((await rpc(db, uid, "list_trips", { p: { issue: "date_order", size: 60, sort: [{ id: "s_no" }] } })).rows.map((x: { s_no: number; trip_date: string }) => [x.s_no, x.trip_date])));
  console.log(JSON.stringify((await rpc(db, uid, "trip_report", { p: {}, p_group: "company" })).map((x: { label: string; trips: number; amount: number }) => [x.label, x.trips, x.amount])));
});
