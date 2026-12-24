import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { Button, Empty } from "@/components/ui";
import { getMe } from "@/lib/server";
export default async function Page() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.status === "active") redirect("/dashboard");
  return <main className="flex min-h-dvh items-center justify-center"><Empty title={me.status === "pending" ? "Your account is waiting for approval" : "This account is switched off"}><p>{me.status === "pending" ? "An admin has been told. Reload this page after they approve you." : "Contact an admin if you think this is a mistake."}</p><form action={signOut}><Button type="submit" className="mt-4">Sign out</Button></form></Empty></main>;
}
