import { Shell } from "@/components/shell";
import { requirePage } from "@/lib/server";
export default async function AppLayout({ children }: { children: React.ReactNode }) { return <Shell me={await requirePage()}>{children}</Shell>; }
