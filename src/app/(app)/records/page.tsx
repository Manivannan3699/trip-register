"use client";
import { Records } from "@/components/records";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { filterSchema, toQuery } from "@/lib/schemas";
import { rows } from "@/lib/nav";
import { rpc } from "@/lib/api";
import { page } from "@/components/page";
import type { TripPage } from "@/lib/types";
export default page("Trips", "trips.view", async (me, raw) => {
  const saved = rows();
  const f = filterSchema.parse({ ...raw, size: raw.size ?? saved });
  const [page, lists, views] = await Promise.all([rpc<TripPage>("list_trips", { p: toQuery(f) }), rpc<Lists>("get_lists"), rpc<{ id: number; name: string; query: string }[]>("saved_filters_list")]);
  return <><PageHead title={f.deleted ? "Deleted trips" : "Trips"} /><Records page={page} filters={f} lists={lists} views={views} /></>;
});
