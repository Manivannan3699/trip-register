"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@/lib/nav";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { routeHint, saveTrip } from "@/app/actions";
import type { Lists, Trip } from "@/lib/fields";
import { day, money } from "@/lib/format";
import { tripSchema, type TripForm as Values } from "@/lib/schemas";
import { useMe } from "./shell";
import { Button, Card, Combo, Dialog, Field, Input, inputClass, Select } from "./ui";

const DRAFT = "trip-draft";
const values = (t: Partial<Trip>, today: string): Values => ({ trip_date: t.trip_date ?? today, vehicle_no: t.vehicle_no ?? "", from_location: t.from_location ?? "", to_location: t.to_location ?? "", company: t.company ?? "", vehicle_type: t.vehicle_type ?? "", llr_no: t.llr_no ?? "", vehicles_diesel: t.vehicles_diesel ?? "", amount: t.amount == null ? "" : String(t.amount), amount_note: t.amount_note ?? "", extra_notes: t.extra_notes ?? "" });
const NAMES: Record<keyof Values, string> = { trip_date: "Date", vehicle_no: "Vehicle no", from_location: "From", to_location: "To", company: "Company", vehicle_type: "Vehicle type", llr_no: "LLR no", vehicles_diesel: "All vehicles / diesel", amount: "Amount", amount_note: "Amount note", extra_notes: "Notes" };

export function TripForm({ trip, copyOf, lists }: { trip?: Trip; copyOf?: Trip; lists: Lists }) {
  const me = useMe(), router = useRouter(), [version, setVersion] = useState(trip?.version ?? null);
  const start = values(trip ?? (copyOf ? { ...copyOf, trip_date: me.today, llr_no: null, amount_note: null, extra_notes: null } : { vehicle_type: lists.vehicle_types[0]?.name }), me.today);
  const { register, control, handleSubmit, reset, watch, setValue, getValues, setFocus, formState: { errors, isDirty, isSubmitting, dirtyFields } } = useForm<Values>({ resolver: zodResolver(tripSchema), defaultValues: start });
  const [conflict, setConflict] = useState<Trip | null>(null), [dup, setDup] = useState<{ no: number; again: boolean } | null>(null), [draft, setDraft] = useState<Values | null>(null), [hint, setHint] = useState("");
  const saved = useRef(false), isNew = !trip;
  const on = (k: keyof Lists, current: string) => lists[k].filter((x) => x.active || x.name === current).map((x) => x.name);

  // Unsent entries survive a closed tab or a dropped connection
  useEffect(() => { if (isNew && !copyOf) try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null"); if (tripSchema.partial().safeParse(d).success && d) setDraft(d); } catch {} }, [isNew, copyOf]);
  useEffect(() => { if (!isNew) return; const s = watch((v) => { try { localStorage.setItem(DRAFT, JSON.stringify(v)); } catch {} }); return () => s.unsubscribe(); }, [isNew, watch]);
  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => { if (!saved.current) e.preventDefault(); };
    const click = (e: MouseEvent) => { const a = (e.target as HTMLElement).closest("a"); if (a && !saved.current && !e.ctrlKey && !e.metaKey && a.target !== "_blank" && !window.confirm("Leave without saving this trip?")) { e.preventDefault(); e.stopPropagation(); } };
    addEventListener("beforeunload", warn); document.addEventListener("click", click, true);
    return () => { removeEventListener("beforeunload", warn); document.removeEventListener("click", click, true); };
  }, [isDirty]);

  // Same route and vehicle as before: offer the same company, type and amount
  const [vehicle, from, to] = watch(["vehicle_no", "from_location", "to_location"]);
  useEffect(() => {
    if (!isNew || !vehicle || !from || !to) { setHint(""); return; }
    let live = true;
    void routeHint(from, to, vehicle).then((r) => {
      if (!live || !r.ok) return;
      const names: string[] = [], h = r.data, now = getValues();
      if (h.company && !now.company) { setValue("company", h.company); names.push(h.company); }
      if (h.amount != null && !now.amount) { setValue("amount", String(h.amount)); names.push(money(h.amount)); }
      if (h.vehicle_type && !dirtyFields.vehicle_type) setValue("vehicle_type", h.vehicle_type);
      setHint(names.length ? `Filled in ${names.join(" and ")} from the last trip on this route. Change it if it is different.` : "");
    }).catch(() => {});
    return () => { live = false; };
  }, [vehicle, from, to, isNew]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (again: boolean, allowDuplicate = false, over = version) => handleSubmit(async (form) => {
    const r = await saveTrip({ id: trip?.id ?? null, version: over, form, allowDuplicate }).catch(() => ({ ok: false as const, error: "Could not reach the server. Your entry is still here; try again." }));
    if (!r.ok) { toast.error(r.error); return; }
    if (r.data.conflict) { setConflict(r.data.conflict); return; }
    if (r.data.duplicate) { setDup({ no: r.data.duplicate, again }); return; }
    setDup(null); setConflict(null);
    if (isNew) try { localStorage.removeItem(DRAFT); } catch {}
    toast.success(isNew ? `Trip ${r.data.trip!.s_no} added` : "Changes saved");
    if (again) { reset({ ...values({}, me.today), trip_date: form.trip_date, vehicle_type: form.vehicle_type }); try { localStorage.removeItem(DRAFT); } catch {} setTimeout(() => setFocus("vehicle_no"), 50); router.refresh(); }
    else { saved.current = true; router.push(isNew ? "/records" : `/records/view?id=${trip!.id}`); router.refresh(); }
  });
  const combo = (name: "vehicle_no" | "from_location" | "to_location" | "company", kind: keyof Lists) => <Field label={NAMES[name]} required error={errors[name]?.message}>{(p) => <Controller name={name} control={control} render={({ field }) => <Combo {...p} value={field.value} onChange={field.onChange} options={on(kind, field.value)} />} />}</Field>;
  const mine = getValues();
  const changed = conflict ? (Object.keys(NAMES) as (keyof Values)[]).filter((k) => values(conflict, me.today)[k] !== mine[k]) : [];

  return <form onSubmit={(e) => { void submit(false)(e); }} noValidate className="max-w-3xl">
    {draft && !isDirty && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 px-4 py-2.5"><p>You have a trip you started but did not save{draft.vehicle_no && ` (${draft.vehicle_no})`}.</p><div className="flex gap-2"><Button onClick={() => { reset({ ...values({}, me.today), ...draft }, { keepDefaultValues: true }); setDraft(null); }}>Continue it</Button><Button variant="ghost" onClick={() => { localStorage.removeItem(DRAFT); setDraft(null); }}>Discard</Button></div></div>}
    <Card className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      <Field label="Date" required error={errors.trip_date?.message}>{(p) => <Input {...p} type="date" {...register("trip_date")} />}</Field>{combo("vehicle_no", "vehicles")}
      {combo("from_location", "locations")}{combo("to_location", "locations")}
      <Field label="LLR no" error={errors.llr_no?.message}>{(p) => <Input {...p} inputMode="numeric" autoComplete="off" {...register("llr_no")} />}</Field>
      <Field label="Vehicle type" required error={errors.vehicle_type?.message}>{(p) => <Select {...p} {...register("vehicle_type")}><option value="">Choose</option>{on("vehicle_types", start.vehicle_type).map((o) => <option key={o}>{o}</option>)}</Select>}</Field>
      {combo("company", "companies")}
      <Field label="Amount" error={errors.amount?.message} hint="Rupees. Leave blank if not agreed yet.">{(p) => <Input {...p} inputMode="decimal" autoComplete="off" {...register("amount")} />}</Field>
      {hint && <p role="status" className="text-[13px] text-soft sm:col-span-2">{hint}</p>}
      <Field label="Amount note" className="sm:col-span-2" error={errors.amount_note?.message} hint="Diesel, toll, advance and so on. Not counted in totals.">{(p) => <Input {...p} autoComplete="off" {...register("amount_note")} />}</Field>
      <Field label="All vehicles / diesel" error={errors.vehicles_diesel?.message} hint="Same column as in the Excel sheet.">{(p) => <Input {...p} autoComplete="off" {...register("vehicles_diesel")} />}</Field>
      <Field label="Notes" error={errors.extra_notes?.message}>{(p) => <textarea {...p} rows={2} className={inputClass + " h-auto py-2"} {...register("extra_notes")} />}</Field>
    </Card>
    <p className="mt-3 text-[13px] text-soft">{isNew ? "The S.No is given automatically. " : `Trip ${trip.s_no}. `}{isNew && <>Entered by {me.full_name || me.email}.</>}</p>
    <div className="sticky bottom-0 -mx-4 mt-4 flex flex-wrap gap-2 border-t bg-bg px-4 py-3 md:static md:mx-0 md:border-0 md:px-0">
      <Button type="submit" variant="primary" busy={isSubmitting}>{isNew ? "Save" : "Save changes"}</Button>{isNew && <Button disabled={isSubmitting} onClick={() => void submit(true)()}>Save and new</Button>}
      <Button variant="ghost" disabled={!isDirty} onClick={() => reset()}>Reset</Button><Button variant="ghost" onClick={() => { if (!isDirty || window.confirm("Leave without saving this trip?")) { saved.current = true; router.back(); } }}>Cancel</Button></div>
    <Dialog open={!!dup} onClose={() => setDup(null)} title="This trip looks like a duplicate" footer={<><Button onClick={() => setDup(null)}>Go back</Button><Button variant="primary" busy={isSubmitting} onClick={() => void submit(!!dup?.again, true)()}>Save anyway</Button></>}><p>Trip {dup?.no} has the same date, vehicle, route and LLR number.</p></Dialog>
    <Dialog open={!!conflict} onClose={() => setConflict(null)} title="Someone else changed this trip" footer={conflict?.deleted_at ? <Button onClick={() => router.push("/records")}>Back to trips</Button> : <><Button onClick={() => { reset(values(conflict!, me.today)); setVersion(conflict!.version); setConflict(null); }}>Use their version</Button><Button variant="primary" busy={isSubmitting} onClick={() => { setVersion(conflict!.version); void submit(false, false, conflict!.version)(); }}>Keep mine</Button></>}>
      {conflict?.deleted_at ? <p>It was deleted on {day(conflict.deleted_at, me.settings.date_format)}, so your changes cannot be saved.</p> : <><p className="mb-3">{conflict?.updated_by ?? "Another user"} saved it while you were editing. Nothing has been overwritten.</p><table className="w-full"><thead className="text-left text-soft"><tr><th className="py-1 font-medium">Field</th><th className="font-medium">Theirs</th><th className="font-medium">Yours</th></tr></thead><tbody>{changed.map((k) => <tr key={k} className="border-t"><td className="py-1.5 pr-2 text-soft">{NAMES[k]}</td><td className="pr-2">{conflict && values(conflict, me.today)[k] || "blank"}</td><td className="font-medium">{mine[k] || "blank"}</td></tr>)}</tbody></table></>}</Dialog>
  </form>;
}
