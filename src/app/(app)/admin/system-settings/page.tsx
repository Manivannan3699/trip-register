import { SystemSettings } from "@/components/account";
import { PageHead } from "@/components/ui";
import { requirePage } from "@/lib/server";
export const metadata = { title: "System settings" };
export default async function Page() { const me = await requirePage("settings.manage"); return <><PageHead title="System settings" /><SystemSettings s={me.settings} /></>; }
