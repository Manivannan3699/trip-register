"use client";
import { Exporter } from "@/components/exporter";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { rpc } from "@/lib/api";
import { page } from "@/components/page";
export default page("Export", "trips.export", async (me, raw) => { return <><PageHead title="Export" sub="To export a more exact selection, filter the Trips page and use Export there." /><Exporter lists={await rpc<Lists>("get_lists")} /></>; });
