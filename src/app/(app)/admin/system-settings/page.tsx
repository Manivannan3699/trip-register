"use client";
import { SystemSettings } from "@/components/account";
import { PageHead } from "@/components/ui";
import { rpc } from "@/lib/api";
import { page } from "@/components/page";
export default page("System settings", "settings.manage", async (me, raw) => { return <><PageHead title="System settings" /><SystemSettings s={me.settings} /></>; });
