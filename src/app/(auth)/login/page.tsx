import { LoginForm } from "@/components/auth-forms";
export const metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams, n = q.next ?? "";
  // only paths inside this site, so a crafted link cannot send someone elsewhere after signing in
  const next = /^\/(?![/\\])[^\s\\]*$/.test(n) ? n : "/dashboard";
  return <LoginForm next={next} note={q.confirmed ? "Your email is confirmed. You can sign in now." : q.idle ? "You were signed out after a period of no activity." : undefined} />;
}
