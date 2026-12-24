"use client";
import { Copy, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { bulkTrips } from "@/app/actions";
import type { Trip } from "@/lib/fields";
import { useCan } from "./shell";
import { Button, Dialog, LinkButton } from "./ui";
export function TripActions({ trip }: { trip: Trip }) {
  const can = useCan(), router = useRouter(), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  const act = async (a: "delete" | "restore") => { setBusy(true); const r = await bulkTrips([trip.id], a); setBusy(false); setAsk(false); if (!r.ok) { toast.error(r.error); return; } toast.success(a === "delete" ? "Trip deleted" : "Trip restored"); if (a === "delete") router.push("/records"); router.refresh(); };
  if (trip.deleted_at) return can("trips.restore") ? <Button variant="primary" busy={busy} onClick={() => act("restore")}><RotateCcw className="size-4" />Restore</Button> : null;
  return <>{(can("trips.edit") || (can("trips.edit_own") && trip.mine)) && <LinkButton variant="primary" href={`/records/${trip.id}/edit`}><Pencil className="size-4" />Edit</LinkButton>}{can("trips.create") && <LinkButton href={`/data-entry?copy=${trip.id}`}><Copy className="size-4" />Duplicate</LinkButton>}{can("trips.delete") && <Button onClick={() => setAsk(true)}><Trash2 className="size-4" />Delete</Button>}
    <Dialog open={ask} onClose={() => setAsk(false)} title={`Delete trip ${trip.s_no}?`} footer={<><Button onClick={() => setAsk(false)}>Keep it</Button><Button variant="danger" busy={busy} onClick={() => act("delete")}>Delete trip</Button></>}><p>It moves to Deleted trips, where an admin can restore it.</p></Dialog></>;
}
