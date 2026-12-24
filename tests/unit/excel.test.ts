import { expect, test } from "vitest";
import ExcelJS from "exceljs";
import { autoMap, buildWorkbook, convert, EXPORT_HEADERS, exportRow, parseCsv, readFile, toCsv, toDate } from "@/lib/excel";
import type { Trip } from "@/lib/fields";
const wb = () => new ExcelJS.Workbook();
const HEAD = ["S.NO", "DATE", "DATE ENTRY", "VEHICLE NO", "FROM", "TO", "LLR NO", "All VEHICLES.  DIESEL", "VECHICLE TYPE", "AMOUNT", "COMPANY", "Month", "Year", null, new Date(Date.UTC(2024, 9, 3))];
async function sample() {
  const b = wb(), ws = b.addWorksheet("MAIN");
  ws.addRow(["Prop: Someone"]); ws.addRow([]); ws.addRow(HEAD);
  ws.addRow([1, new Date(Date.UTC(2026, 4, 1)), null, "TN 01 A 1", "A ", "B", 10, null, "20-FT", 2300, "X", { formula: 'TEXT(B4,"mmmm")', result: "May" }, 2026]);
  ws.addRow([2, new Date(Date.UTC(2026, 4, 1)), null, "TN 01 A 1", "A", "B", 11, 6395740869, "20-FT", "diesel. 5100", "X", "May", 2026, "side note"]);
  ws.addRow([2, "31/02/2026", null, "TN 01 A 1", "A", "B", 12, null, "20-FT", 1, "X"]);
  ws.addRow([2, "15/05/2026", null, "TN 01 A 1", "A", "B", 13, null, "20-FT", "1,500", null]);
  ws.addRow([null, new Date(Date.UTC(2026, 4, 1)), null, "TN 01 A 1", "A", "B", 11, null, "20-FT", 5, "X"]);
  ws.addRow([7, new Date(Date.UTC(2026, 4, 1)), null, null, null, null, null, null, "20-FT", null, null, "May", 2026]);
  ws.getCell("J4").font = { strike: true };
  return readFile("a.xlsx", (await b.xlsx.writeBuffer()) as ArrayBuffer, wb);
}
test("finds the header, maps columns and converts rows without losing anything", async () => {
  const [s] = await sample();
  expect(s.headerRow).toBe(3);
  const map = autoMap(s.headers);
  expect(map.slice(0, 13)).toEqual(["s_no", "trip_date", "ignore", "vehicle_no", "from_location", "to_location", "llr_no", "vehicles_diesel", "vehicle_type", "amount", "company", "ignore", "ignore"]);
  const r = convert(s, map, "2026-12-24");
  expect(r.blank).toBe(1);
  expect(r.rows.map((x) => [x.row, x.s_no, x.trip_date, x.amount, x.amount_note])).toEqual([[4, 1, "2026-05-01", 2300, null], [5, 2, "2026-05-01", null, "diesel. 5100"], [7, null, "2026-05-15", 1500, null], [8, null, "2026-05-01", 5, null]]);
  expect(r.rows[0]).toMatchObject({ crossed_out: true, from_location: "A", llr_no: "10" });
  expect(r.rows[1]).toMatchObject({ extra_notes: "Column N: side note", vehicles_diesel: "6395740869", crossed_out: false });
  expect(r.problems.filter((p) => p.level === "error")).toMatchObject([{ row: 6, column: "Date" }]);
  expect(r.problems.some((p) => p.message.startsWith("Same trip as row 5"))).toBe(true);
});
test("dates are read day first and impossible dates are refused", () => {
  expect(["03/04/2026", "3-Apr-26", "2026-04-03", 46115].map(toDate)).toEqual(Array(4).fill("2026-04-03"));
  expect(["31/02/2026", "hello", "", "13/13/2026", 5].map(toDate)).toEqual(Array(5).fill(null));
});
test("rejects files that are not spreadsheets, whatever the name", async () => {
  await expect(readFile("a.xlsx", new TextEncoder().encode("<html>").buffer as ArrayBuffer, wb)).rejects.toThrow("not an Excel");
  await expect(readFile("a.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer, wb)).rejects.toThrow("old .xls");
});
test("export can be imported again with nothing changed", async () => {
  const t = { s_no: 9, trip_date: "2026-05-01", vehicle_no: "TN 01 A 1", from_location: "A", to_location: "B", llr_no: "10", vehicles_diesel: null, vehicle_type: "20-FT", amount: 2300, amount_note: "toll. 300", company: "X", extra_notes: "n" } as Trip;
  const buf = (await buildWorkbook(wb(), EXPORT_HEADERS, [exportRow(t)]).xlsx.writeBuffer()) as ArrayBuffer;
  const csv = new TextEncoder().encode(toCsv(EXPORT_HEADERS, [exportRow(t)])).buffer as ArrayBuffer;
  for (const [name, data] of [["a.xlsx", buf], ["a.csv", csv]] as const) {
    const [s] = await readFile(name, data, wb);
    expect(convert(s, autoMap(s.headers), "2026-12-24").rows[0]).toMatchObject({ s_no: 9, trip_date: "2026-05-01", amount: 2300, amount_note: "toll. 300", extra_notes: "n", llr_no: "10" });
  }
});
test("CSV quoting and formula protection", () => {
  expect(parseCsv('a,"b ""x"", c"\r\n1,2')).toEqual([["a", 'b "x", c'], ["1", "2"]]);
  expect(toCsv(["a"], [["=1+1"]])).toContain("'=1+1");
});
