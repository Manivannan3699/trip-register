/** The Excel workbook's columns and where each one lives in the app. Nothing else in the code repeats this mapping. */
export type FieldKey = "s_no" | "trip_date" | "vehicle_no" | "from_location" | "to_location" | "llr_no" | "vehicles_diesel" | "vehicle_type" | "amount" | "amount_note" | "company" | "extra_notes";
export type Field = { key: FieldKey; label: string; excel: string; match: string[]; required?: boolean; list?: ListKind };
export type ListKind = "vehicles" | "locations" | "companies" | "vehicle_types";

export const FIELDS: Field[] = [
  { key: "s_no", label: "S.No", excel: "S.NO", match: ["sno", "slno", "serialno"] },
  { key: "trip_date", label: "Date", excel: "DATE", match: ["date", "tripdate"], required: true },
  { key: "vehicle_no", label: "Vehicle no", excel: "VEHICLE NO", match: ["vehicleno", "vehiclenumber", "vehicle"], required: true, list: "vehicles" },
  { key: "from_location", label: "From", excel: "FROM", match: ["from"], required: true, list: "locations" },
  { key: "to_location", label: "To", excel: "TO", match: ["to"], required: true, list: "locations" },
  { key: "llr_no", label: "LLR no", excel: "LLR NO", match: ["llrno", "lrno", "llr"] },
  { key: "vehicles_diesel", label: "All vehicles / diesel", excel: "All VEHICLES.  DIESEL", match: ["allvehiclesdiesel"] },
  { key: "vehicle_type", label: "Vehicle type", excel: "VECHICLE TYPE", match: ["vechicletype", "vehicletype", "type"], required: true, list: "vehicle_types" },
  { key: "amount", label: "Amount", excel: "AMOUNT", match: ["amount", "amt"] },
  { key: "amount_note", label: "Amount note", excel: "AMOUNT NOTE", match: ["amountnote"] },
  { key: "company", label: "Company", excel: "COMPANY", match: ["company"], required: true, list: "companies" },
  { key: "extra_notes", label: "Notes", excel: "NOTES", match: ["notes", "remarks"] },
];
/** Worked out from DATE in the workbook, so they are never stored. DATE ENTRY only triggered today's date. */
export const CALCULATED = ["month", "year", "dateentry"];
export const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export type Trip = {
  id: number; s_no: number; trip_date: string; vehicle_no: string | null; from_location: string | null; to_location: string | null; llr_no: string | null;
  vehicles_diesel: string | null; vehicle_type: string | null; amount: number | null; amount_note: string | null; company: string | null; extra_notes: string | null;
  crossed_out: boolean; version: number; created_at: string; created_by: string | null; updated_at: string; updated_by: string | null; deleted_at: string | null; mine: boolean; imported: boolean;
};
export type ListItem = { name: string; active: boolean; used: number };
export type Lists = Record<ListKind, ListItem[]>;

/** Groups that can be left out of counts and totals. Everything is counted unless the user picks one. */
export const LEAVE_OUT = { crossed_out: "Crossed out in Excel", amount_text: "Text in the amount column", no_amount: "No amount", missing: "Missing details", date_order: "Date looks wrong" } as const;
export const ISSUES: Record<string, { label: string; help: string; level: "fix" | "check" | "info" }> = {
  missing: { label: "Missing details", help: "Vehicle, from, to, type or company is blank. Open each trip and fill it in.", level: "fix" },
  duplicate: { label: "Possible duplicates", help: "Same date, vehicle, route and LLR as another trip. Delete the extra one if it was entered twice.", level: "fix" },
  date_order: { label: "Date looks wrong", help: "The date is more than 45 days away from the trips around it, often a wrong year or month.", level: "fix" },
  future: { label: "Future dates", help: "The date is later than today.", level: "fix" },
  llr_text: { label: "LLR is not a number", help: "The LLR has letters, dots or several numbers in it.", level: "check" },
  no_llr: { label: "No LLR number", help: "The trip has no LLR number.", level: "check" },
  amount_text: { label: "Text in the amount column", help: "Kept word for word as an amount note. These mostly look like diesel, toll and advance payments, and are not counted in totals.", level: "info" },
  no_amount: { label: "No amount", help: "Not counted in amount totals.", level: "info" },
  crossed_out: { label: "Crossed out in Excel", help: "The amount had a line through it in the workbook. It is still counted in totals.", level: "info" },
};
