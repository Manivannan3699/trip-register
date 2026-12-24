import { Users } from "@/components/admin";
import { PageHead } from "@/components/ui";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Users" };
export default async function Page() { await requirePage("users.manage"); return <><PageHead title="Users" /><Users {...(await rpc<Parameters<typeof Users>[0]>("list_users"))} /></>; }
