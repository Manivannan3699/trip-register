"use client";
import { Users } from "@/components/admin";
import { PageHead } from "@/components/ui";
import { rpc } from "@/lib/api";
import { page } from "@/components/page";
export default page("Users", "users.manage", async (me, raw) => { return <><PageHead title="Users" /><Users {...(await rpc<Parameters<typeof Users>[0]>("list_users"))} /></>; });
