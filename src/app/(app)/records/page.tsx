import { cookies } from "next/headers";
import { Records } from "@/components/records";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { filterSchema, toQuery } from "@/lib/schemas";
import { requirePage, rpc } from "@/lib/server";
import type { TripPage } from "@/lib/types";
export const metadata = { title: "Trips" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requirePage("trips.view");
  const raw = await searchParams, saved = (await cookies()).get("rows")?.value;
  const f = filterSchema.parse({ ...raw, size: raw.size ?? saved });
  const [page, lists, views] = await Promise.all([rpc<TripPage>("list_trips", { p: toQuery(f) }), rpc<Lists>("get_lists"), rpc<{ id: number; name: string; query: string }[]>("saved_filters_list")]);
  return <><PageHead title={f.deleted ? "Deleted trips" : "Trips"} /><Records page={page} filters={f} lists={lists} views={views} /></>;
}
