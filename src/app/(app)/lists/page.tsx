"use client";
import { ListEditor } from "@/components/list-editor";
import { PageHead } from "@/components/ui";
import type { Lists } from "@/lib/fields";
import { rpc } from "@/lib/api";
import { page } from "@/components/page";
export default page("Lists", "lists.manage", async (me, raw) => { return <><PageHead title="Lists" sub="The choices offered when someone adds a trip. This replaces the LIST sheet." /><ListEditor lists={await rpc<Lists>("get_lists")} /></>; });
