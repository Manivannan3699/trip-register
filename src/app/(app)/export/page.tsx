import { Exporter } from "@/components/exporter";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Export" };
export default async function Page() { await requirePage("trips.export"); return <><PageHead title="Export" sub="To export a more exact selection, filter the Trips page and use Export there." /><Exporter lists={await rpc<Lists>("get_lists")} /></>; }
