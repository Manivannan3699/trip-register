import { notFound, redirect } from "next/navigation";
import { TripForm } from "@/components/trip-form";
import { PageHead } from "@/components/ui";
import type { Lists, Trip } from "@/lib/fields";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Edit trip" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePage("trips.view"), id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const [trip, lists] = await Promise.all([rpc<Trip | null>("get_trip", { p_id: id }), rpc<Lists>("get_lists")]);
  if (!trip) notFound();
  if (trip.deleted_at || !(me.permissions.includes("trips.edit") || (me.permissions.includes("trips.edit_own") && trip.mine))) redirect(`/records/${id}`);
  return <><PageHead title={`Edit trip ${trip.s_no}`} /><TripForm trip={trip} lists={lists} /></>;
}
