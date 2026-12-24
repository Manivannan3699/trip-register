"use client";
import { useEffect, useState } from "react";
import { signOut } from "@/app/actions";
import { Button, Empty } from "@/components/ui";
import { getMe } from "@/lib/api";
import { useRouter } from "@/lib/nav";
import type { Me } from "@/lib/types";
export default function Page() {
  const [me, setMe] = useState<Me | null>(null), router = useRouter();
  useEffect(() => { getMe().then((m) => { if (!m) router.replace("/login"); else if (m.status === "active") router.replace("/dashboard"); else setMe(m); }, () => {}); }, [router]);
  if (!me) return null;
  return <main className="flex min-h-dvh items-center justify-center"><Empty title={me.status === "pending" ? "Your account is waiting for approval" : "This account is switched off"}><p>{me.status === "pending" ? "An admin has been told. Reload this page after they approve you." : "Contact an admin if you think this is a mistake."}</p><Button className="mt-4" onClick={() => void signOut()}>Sign out</Button></Empty></main>;
}
