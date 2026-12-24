import { TripForm } from "@/components/trip-form";
import { PageHead } from "@/components/ui";
import type { Lists, Trip } from "@/lib/fields";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Add trip" };
export default async function Page({ searchParams }: { searchParams: Promise<{ copy?: string }> }) {
  await requirePage("trips.create");
  const id = Number((await searchParams).copy);
  const [lists, copy] = await Promise.all([rpc<Lists>("get_lists"), Number.isSafeInteger(id) && id > 0 ? rpc<Trip | null>("get_trip", { p_id: id }) : null]);
  return <><PageHead title={copy ? `Copy of trip ${copy.s_no}` : "Add trip"} sub={copy ? "Everything is copied except the date, LLR number and notes." : undefined} /><TripForm key={copy?.id ?? "new"} lists={lists} copyOf={copy ?? undefined} /></>;
}
