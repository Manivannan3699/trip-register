"use client";
import { DisplaySettings } from "@/components/account";
import { PageHead } from "@/components/ui";
import { rows } from "@/lib/nav";
import { page } from "@/components/page";
export default page("Display settings", null, async (me, raw) => { return <><PageHead title="Display settings" sub="These apply to you, on this device." /><DisplaySettings rows={rows() ?? "50"} /></>; });
