import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import ExcelJS from "exceljs";
const API = "http://127.0.0.1:54321", PW = "correct-horse-9";
test.describe.configure({ mode: "serial" });
let boss: Page, editor: Page; const problems: string[] = [];
const watch = (p: Page) => { p.on("console", (m) => { if (m.type() === "error" && !/WebSocket|realtime|status of 4|ERR_ABORTED/.test(m.text())) problems.push(m.text()); }); p.on("pageerror", (e) => problems.push(String(e))); return p; };
const open = async (b: Browser) => watch(await (await b.newContext({ acceptDownloads: true })).newPage());
const mail = async (to: string, kind: string) => (await (await fetch(`${API}/test/mails`)).json()).filter((m: { to: string; kind: string }) => m.to === to && m.kind === kind).at(-1).link as string;
async function join(p: Page, name: string) {
  await p.goto("./register"); await p.getByLabel("Full name").fill(name); await p.getByLabel("Email").fill(`${name}@test.local`); await p.getByLabel("Password", { exact: true }).fill(PW);
  await p.getByRole("button", { name: "Create account" }).click(); await expect(p.getByRole("heading", { name: "Check your email" })).toBeVisible(); await p.goto(await mail(`${name}@test.local`, "signup"));
}
async function signIn(p: Page, email: string, pw = PW) { await p.goto("./login"); await p.getByLabel("Email").fill(email); await p.getByLabel("Password", { exact: true }).fill(pw); await p.getByRole("button", { name: "Sign in" }).click(); }
const pick = async (p: Page, label: string, value: string) => { const c = p.getByRole("combobox", { name: label, exact: false }).first(); await c.click(); await c.fill(value); await p.getByRole("option", { name: value, exact: true }).click(); };

test("private pages send visitors to sign in, and next= cannot leave the site", async ({ page }) => {
  for (const u of ["/dashboard", "/records", "/records/view?id=1", "/import", "/admin/users", "/admin/audit-logs"]) { await page.goto("." + u); await expect(page).toHaveURL(/\/login\/?\?next=/); }
  const html = await (await page.request.get("./login/")).text(); expect(html).toContain("Content-Security-Policy"); expect(html).not.toContain("'unsafe-eval'"); expect(html).toMatch(/script-src 'self' 'sha256-/);
});
test("registration, approval and roles", async ({ browser }) => {
  boss = await open(browser); await join(boss, "boss"); await expect(boss.getByText("waiting for approval")).toBeVisible();
  await fetch(`${API}/test/super-admin`, { method: "POST", body: JSON.stringify({ email: "boss@test.local" }) });
  await boss.goto("./dashboard"); await expect(boss.getByText("No trips yet")).toBeVisible();
  editor = await open(browser); await join(editor, "editor"); await expect(editor.getByText("waiting for approval")).toBeVisible();
  await editor.goto("./records"); await expect(editor).toHaveURL(/waiting/);
  await boss.goto("./admin/users"); await boss.getByLabel("Role of editor").selectOption("editor"); await boss.getByRole("button", { name: "Approve" }).click(); await expect(boss.getByText("Account approved")).toBeVisible();
  await editor.goto("./dashboard"); await expect(editor.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  for (const u of ["/import", "/admin/users", "/lists", "/admin/system-settings"]) { await editor.goto("." + u); await expect(editor).toHaveURL(/no-access/); }
});
test("import a workbook, twice", async () => {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("MAIN"); ws.addRow(["Prop: Test"]); ws.addRow(["S.NO", "DATE", "DATE ENTRY", "VEHICLE NO", "FROM", "TO", "LLR NO", "All VEHICLES.  DIESEL", "VECHICLE TYPE", "AMOUNT", "COMPANY", "Month", "Year"]);
  for (let i = 1; i <= 600; i++) ws.addRow([i, new Date(Date.UTC(2026, i % 12, 1 + (i % 28))), null, i % 2 ? "TN 01 AA 1111" : "TN 02 BB 2222", "Yard", i % 3 ? "Port" : "Depot", 1000 + i, null, "20-FT", i % 5 ? 2300 : "diesel. 5100", i % 4 ? "ALPHA" : "ALPAH"]);
  for (let i = 601; i <= 700; i++) ws.addRow([i, null, null, null, null, null, null, null, "20-FT"]);
  const file = { name: "book.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(await wb.xlsx.writeBuffer()) };
  await boss.goto("./import"); await boss.getByLabel("Excel or CSV file").setInputFiles({ ...file, buffer: Buffer.from("not excel") }); await expect(boss.getByRole("alert").filter({ hasText: "not an Excel" })).toBeVisible();
  for (const [added, text] of [[600, "600 trips added"], [0, "600 already here, not changed"]] as const) {
    await boss.goto("./import"); await boss.getByLabel("Excel or CSV file").setInputFiles(file); await boss.getByRole("button", { name: "Import 600 trips" }).click(); await boss.getByRole("button", { name: "Import now" }).click();
    await expect(boss.getByText("Import finished", { exact: true })).toBeVisible({ timeout: 30_000 }); await expect(boss.getByText(text)).toBeVisible(); expect(added).toBeDefined();
  }
});
test("add a trip, with checks, suggestions and a duplicate warning", async () => {
  await editor.goto("./data-entry"); await editor.getByRole("button", { name: "Save", exact: true }).click(); await expect(editor.getByText("Choose a vehicle", { exact: true })).toBeVisible();
  await pick(editor, "Vehicle no", "TN 01 AA 1111"); await pick(editor, "From", "Yard"); await pick(editor, "To", "Port"); await expect(editor.getByText(/Filled in/)).toBeVisible(); await expect(editor.getByLabel("Amount", { exact: true })).toHaveValue("2300");
  await editor.getByLabel("Amount", { exact: true }).fill("12x"); await editor.getByLabel("LLR no").fill("777"); await editor.getByRole("button", { name: "Save", exact: true }).click(); await expect(editor.getByText("Enter a number, such as 2300")).toBeVisible();
  await editor.getByLabel("Amount", { exact: true }).fill("4100"); await editor.getByRole("button", { name: "Save and new" }).click(); await expect(editor.getByText("Trip 601 added")).toBeVisible();
  await pick(editor, "Vehicle no", "TN 01 AA 1111"); await pick(editor, "From", "Yard"); await pick(editor, "To", "Port"); await editor.getByLabel("LLR no").fill("777"); await expect(editor.getByText(/Filled in/)).toBeVisible(); await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor.getByText("Trip 601 has the same")).toBeVisible(); await editor.getByRole("button", { name: "Go back" }).click();
  editor.once("dialog", (d) => d.accept()); await editor.getByRole("button", { name: "Cancel" }).click();
});
test("search, filter, sort, edit in place, and save a view", async () => {
  await editor.goto("./records"); await editor.getByLabel("Search these trips").fill("tn01aa1111 777"); await expect(editor.getByRole("row")).toHaveCount(2); await expect(editor).toHaveURL(/q=tn01/);
  await editor.getByRole("button", { name: /^Amount of trip 601/ }).click(); const box = editor.getByLabel("Amount of trip 601"); await box.fill("4200"); await box.press("Enter"); await expect(editor.getByRole("button", { name: /^Amount of trip 601: ₹4,200/ })).toBeVisible();
  await editor.goto("./records?company=ALPAH&sort=amount.desc"); await expect(editor.getByText("150", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Save this view" }).click(); await editor.getByLabel("Name for the current").fill("Alpah"); await editor.getByRole("button", { name: "Save view" }).click(); await expect(editor.getByLabel("Saved views")).toContainText("Alpah");
  await expect(editor.getByRole("button", { name: /^Delete trip/ })).toHaveCount(0);
});
test("two people editing the same trip", async () => {
  await boss.goto("./records?q=777"); await boss.getByRole("link", { name: "Edit trip 601" }).click(); await expect(boss.getByLabel("Amount", { exact: true })).toHaveValue("4200");
  await editor.goto("./records?q=777"); await editor.getByRole("button", { name: /^Amount of trip 601/ }).click(); const box = editor.getByLabel("Amount of trip 601"); await box.fill("4300"); await box.press("Enter"); await expect(editor.getByText("Trip 601 updated")).toBeVisible();
  await boss.getByLabel("Amount", { exact: true }).fill("9999"); await boss.getByRole("button", { name: "Save changes" }).click(); await expect(boss.getByText("Someone else changed this trip")).toBeVisible(); await expect(boss.getByRole("cell", { name: "4300" })).toBeVisible();
  await boss.getByRole("button", { name: "Keep mine" }).click(); await expect(boss.getByText("Changes saved")).toBeVisible(); await expect(boss.getByText("Amount: 4300 → 9999")).toBeVisible();
});
test("delete, restore and bulk change", async () => {
  await boss.goto("./records?q=777"); await boss.getByRole("button", { name: "Delete trip 601" }).click(); await boss.getByRole("dialog").getByRole("button", { name: "Delete trip 601" }).click(); await expect(boss.getByText("No trips match")).toBeVisible();
  await boss.goto("./records?deleted=1"); await boss.getByRole("button", { name: "Restore trip 601" }).click(); await expect(boss.getByText("No deleted trips")).toBeVisible();
  await boss.goto("./records?size=25"); await boss.getByLabel("Select this page").check(); await boss.getByRole("button", { name: "Change", exact: true }).click(); await boss.getByLabel("Field").selectOption("amount"); await boss.getByLabel("New value").fill("2600"); await boss.getByRole("button", { name: "Change 25 trips" }).click(); await expect(boss.getByText("25 trips changed")).toBeVisible();
});
test("data quality finds the misspelled company and fixes it only when told to", async () => {
  await boss.goto("./data-quality"); await expect(boss.getByText("ALPAH").first()).toBeVisible(); await boss.getByRole("button", { name: "Change to ALPHA" }).click(); await boss.getByRole("button", { name: /^Change 150 trips/ }).click(); await expect(boss.getByText(/150 trips now say ALPHA/)).toBeVisible();
});
test("exports open as real files with the right rows", async () => {
  await editor.goto("./records?company=ALPHA");
  const [x] = await Promise.all([editor.waitForEvent("download"), editor.getByLabel("Export these trips").selectOption("xlsx")]); const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(await x.path()); expect(wb.worksheets[0].rowCount).toBe(602); expect(wb.worksheets[0].getRow(1).getCell(9).value).toBe("AMOUNT"); expect(wb.worksheets[0].getRow(2).getCell(2).value).toBeInstanceOf(Date);
  const [c] = await Promise.all([editor.waitForEvent("download"), editor.getByLabel("Export these trips").selectOption("csv")]); expect(fs.readFileSync(await c.path(), "utf8").split("\r\n").length).toBe(602);
  await editor.goto("./reports?kind=statement&company=ALPHA&start=2026-01-01&end=2026-12-31"); const [p] = await Promise.all([editor.waitForEvent("download"), editor.getByRole("button", { name: "PDF" }).click()]); expect(fs.readFileSync(await p.path()).subarray(0, 5).toString()).toBe("%PDF-");
});
test("leave-out filter works on every screen that has totals", async () => {
  for (const u of ["/dashboard", "/analytics", "/reports?kind=month"]) { await boss.goto("." + u); await boss.getByLabel("Trips to count").selectOption("no_amount"); await expect(boss).toHaveURL(/without=no_amount/); await expect(boss.locator("h1").first()).toBeVisible(); }
  await boss.goto("./records"); await boss.getByRole("button", { name: "Filters" }).click(); await boss.getByLabel("Trips to count").selectOption("no_amount"); await expect(boss.getByText("Left out: No amount")).toBeVisible(); await expect(boss.getByText(/without an amount/)).toHaveCount(0);
  await boss.goto("./export"); await boss.getByLabel("Trips to count").selectOption("crossed_out");
});
test("every page opens without errors", async () => {
  for (const u of ["/dashboard", "/dashboard?start=&end=", "/analytics", "/reports?kind=month&start=&end=", "/reports?kind=user", "/data-quality", "/import", "/export", "/lists", "/notifications", "/profile", "/settings", "/admin/users", "/admin/roles", "/admin/audit-logs?action=UPDATE", "/admin/system-settings"]) { const r = await boss.goto("." + u); expect(r!.status(), u).toBe(200); await expect(boss.locator("h1").first()).toBeVisible(); await expect(boss.locator("[aria-busy=true]")).toHaveCount(0); await expect(boss.getByText("This page could not load")).toHaveCount(0); }
  await boss.goto("./records/view?id=99999999"); await expect(boss.getByText("Page not found")).toBeVisible();
});
test("invoice tool opens inside the portal and downloads its PDF", async () => {
  const tool = process.env.INVOICE_HTML, lib = process.env.HTML2PDF; test.skip(!tool || !lib, "needs a copy of the invoice page");
  await boss.route("**/AMR-Invoice/", (r) => r.fulfill({ contentType: "text/html", path: tool })); await boss.route("**/html2pdf.bundle.min.js", (r) => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, path: lib }));
  await boss.goto("./dashboard"); await boss.getByRole("link", { name: "Invoice", exact: true }).click(); const f = boss.frameLocator("iframe[title='Invoice tool']");
  await expect(f.locator("body")).toBeVisible(); await boss.waitForTimeout(800); await boss.screenshot({ path: "/tmp/inv1.png" }); console.log((await f.locator("body").innerText()).slice(0, 400));
  await f.getByText("Vision Freight Solutions").first().click(); await boss.waitForTimeout(500); await boss.screenshot({ path: "/tmp/inv2.png" });
  const [d] = await Promise.all([boss.waitForEvent("download", { timeout: 25000 }), f.getByRole("button", { name: "Download PDF" }).click()]); const b = fs.readFileSync(await d.path()); expect(b.subarray(0, 5).toString()).toBe("%PDF-"); console.log("pdf bytes", b.length);
});
test("fits a phone", async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 375, height: 740 }, storageState: await boss.context().storageState() }), p = watch(await c.newPage());
  for (const u of ["/dashboard", "/records", "/data-entry", "/import", "/reports", "/invoice", "/data-quality", "/lists", "/admin/users", "/admin/audit-logs", "/admin/roles"]) { await p.goto("." + u); await expect(p.locator("h1").first()).toBeVisible(); await expect(p.getByRole("status", { name: "Loading" })).toHaveCount(0); expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), u).toBeLessThanOrEqual(0); }
  await p.getByRole("button", { name: "Open menu" }).click(); await p.getByRole("link", { name: "Trips", exact: true }).click(); await expect(p).toHaveURL(/records/); await c.close();
});
test("sign out, wrong password, password reset, switched-off account", async () => {
  await editor.goto("./dashboard"); await editor.getByRole("button", { name: "Your account" }).click(); await editor.getByRole("button", { name: "Sign out" }).click(); await expect(editor).toHaveURL(/login/);
  await signIn(editor, "editor@test.local", "wrong-password-1"); await expect(editor.getByText("Email or password is incorrect.")).toBeVisible();
  await editor.goto("./forgot-password"); await editor.getByLabel("Email").fill("editor@test.local"); await editor.getByRole("button", { name: "Send reset link" }).click(); await expect(editor.getByText("reset link is on its way")).toBeVisible();
  await editor.goto(await mail("editor@test.local", "recovery")); await editor.getByLabel("New password").fill("new-password-77"); await editor.getByRole("button", { name: "Save password" }).click(); await expect(editor).toHaveURL(/dashboard/);
  await boss.goto("./admin/users"); await boss.getByRole("button", { name: "Switch off" }).click(); await expect(boss.getByText("Account switched off")).toBeVisible();
  await editor.goto("./records"); await expect(editor.getByText("This account is switched off")).toBeVisible();
});
test("not keeping me signed in forgets the login when the browser closes", async ({ browser }) => {
  const c = await browser.newContext(), a = await c.newPage(); await a.goto("./login"); await a.getByLabel("Email").fill("boss@test.local"); await a.getByLabel("Password", { exact: true }).fill(PW); await a.getByLabel("Keep me signed in").uncheck(); await a.getByRole("button", { name: "Sign in" }).click(); await expect(a).toHaveURL(/dashboard/); await a.reload(); await expect(a.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  const b = await c.newPage(); await b.goto("./dashboard"); await expect(b).toHaveURL(/login/); await c.close();
});
test("no browser errors along the way", () => { expect(problems).toEqual([]); });
