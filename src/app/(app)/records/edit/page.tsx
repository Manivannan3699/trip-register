"use client";
import NotFound from "@/app/not-found";
import { TripForm } from "@/components/trip-form";
import { PageHead } from "@/components/ui";
import type { Lists, Trip } from "@/lib/fields";
import { rpc } from "@/lib/api";
import { page, Redirect } from "@/components/page";
export default page("Edit trip", "trips.view", async (me, raw) => {
  const id = Number(raw.id);
  if (!Number.isSafeInteger(id)) return <NotFound />;
  const [trip, lists] = await Promise.all([rpc<Trip | null>("get_trip", { p_id: id }), rpc<Lists>("get_lists")]);
  if (!trip) return <NotFound />;
  if (trip.deleted_at || !(me.permissions.includes("trips.edit") || (me.permissions.includes("trips.edit_own") && trip.mine))) return <Redirect to={`/records/view?id=${id}`} />;
  return <><PageHead title={`Edit trip ${trip.s_no}`} /><TripForm trip={trip} lists={lists} /></>;
});
