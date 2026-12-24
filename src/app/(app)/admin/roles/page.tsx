import { RoleMatrix } from "@/components/admin";
import { PageHead } from "@/components/ui";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Permissions" };
export default async function Page() { const me = await requirePage("users.manage"); return <><PageHead title="Permissions" sub={me.role === "super_admin" ? "Changes apply straight away. For editors who may only change their own trips, untick “Edit any trip”." : "Only a super admin can change these."} /><RoleMatrix rows={await rpc<Parameters<typeof RoleMatrix>[0]["rows"]>("role_matrix")} /></>; }
