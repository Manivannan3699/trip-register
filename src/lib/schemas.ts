import { z } from "zod";
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date").refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "This date does not exist");
const pick = (what: string) => z.string().trim().min(1, `Choose ${what}`).max(60);
const note = (n: number) => z.string().trim().max(n, `Use up to ${n} characters`);
/** The entry form. The server runs exactly the same checks. */
export const tripSchema = z.object({
  trip_date: isoDate, vehicle_no: pick("a vehicle"), from_location: pick("where the trip starts"), to_location: pick("where the trip ends"), company: pick("a company"), vehicle_type: pick("a vehicle type"),
  llr_no: note(60), vehicles_diesel: note(120), amount: z.string().trim().refine((s) => s === "" || (/^\d{1,9}(\.\d{1,2})?$/.test(s)), "Enter a number, such as 2300"), amount_note: note(300), extra_notes: note(1000),
});
export type TripForm = z.infer<typeof tripSchema>;
export const patchSchema = z.object({ amount: z.number().min(0).max(999999999).nullable(), llr_no: z.string().trim().max(60).nullable(), company: pick("a company"), vehicle_type: pick("a type"), vehicle_no: pick("a vehicle"), from_location: pick("a place"), to_location: pick("a place"), trip_date: isoDate }).partial().strict();
const s = z.string().trim().max(200).optional().catch(undefined);
export const SORTABLE = ["s_no", "trip_date", "vehicle_no", "from_location", "to_location", "llr_no", "vehicles_diesel", "vehicle_type", "amount", "company", "updated_at"] as const;
const date = isoDate.optional().catch(undefined);
/** Filters as they appear in the address bar */
export const filterSchema = z.object({
  q: s, start: date, end: date, vehicle_no: s, from_location: s, to_location: s, company: s, vehicle_type: s, llr_no: s, issue: s, without: z.enum(["crossed_out", "amount_text", "no_amount", "missing", "date_order"]).optional().catch(undefined), user: z.uuid().optional().catch(undefined),
  deleted: z.literal("1").optional().catch(undefined), sort: s, page: z.coerce.number().int().min(1).max(100000).optional().catch(undefined), size: z.coerce.number().int().min(10).max(200).optional().catch(undefined),
});
export type Filters = z.infer<typeof filterSchema>;
export const parseSort = (v?: string) => (v ?? "").split(",").flatMap((p) => { const [id, d] = p.split("."); return (SORTABLE as readonly string[]).includes(id) ? [{ id, desc: d === "desc" }] : []; }).slice(0, 4);
export const toQuery = (f: Filters) => ({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== "")), sort: parseSort(f.sort), deleted: f.deleted === "1" });
export const passwordSchema = z.string().min(10, "Use at least 10 characters").max(72, "Use up to 72 characters").refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use letters and at least one number");
const cell = z.string().max(2000).nullable();
export const importRowSchema = z.object({ row: z.number().int(), s_no: z.number().int().positive().max(1e9).nullable(), trip_date: isoDate, crossed_out: z.boolean(), amount: z.number().min(0).max(1e10).nullable(), vehicle_no: cell, from_location: cell, to_location: cell, llr_no: cell, vehicles_diesel: cell, vehicle_type: cell, company: cell, amount_note: cell, extra_notes: cell });
