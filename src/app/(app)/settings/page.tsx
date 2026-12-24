import { cookies } from "next/headers";
import { DisplaySettings } from "@/components/account";
import { PageHead } from "@/components/ui";
import { requirePage } from "@/lib/server";
export const metadata = { title: "Display settings" };
export default async function Page() { await requirePage(); return <><PageHead title="Display settings" sub="These apply to you, on this device." /><DisplaySettings rows={(await cookies()).get("rows")?.value ?? "50"} /></>; }
