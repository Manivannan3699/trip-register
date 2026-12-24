import { ListEditor } from "@/components/list-editor";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { requirePage, rpc } from "@/lib/server";
export const metadata = { title: "Lists" };
export default async function Page() { await requirePage("lists.manage"); return <><PageHead title="Lists" sub="The choices offered when someone adds a trip. This replaces the LIST sheet." /><ListEditor lists={await rpc<Lists>("get_lists")} /></>; }
