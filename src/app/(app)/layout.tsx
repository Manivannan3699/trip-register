"use client";
import { useCallback, useEffect, useState } from "react";
import { Failed, Loading } from "@/components/page";
import { Shell } from "@/components/shell";
import { getMe } from "@/lib/api";
import { REFRESH, usePathname, useRouter } from "@/lib/nav";
import type { Me } from "@/lib/types";
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null), [failed, setFailed] = useState(false), router = useRouter(), path = usePathname();
  const load = useCallback(() => {
    getMe().then((m) => {
      setFailed(false);
      if (!m) router.replace(`/login?next=${encodeURIComponent(path + location.search)}`); else if (m.status !== "active") router.replace("/waiting"); else setMe(m);
    }, () => setFailed(true));
  }, [router, path]);
  useEffect(() => { if (!me) load(); }, [me, load]);
  useEffect(() => { addEventListener(REFRESH, load); return () => removeEventListener(REFRESH, load); }, [load]);
  if (!me) return <main className="mx-auto max-w-5xl p-6">{failed ? <Failed retry={load} /> : <Loading />}</main>;
  return <Shell me={me}>{children}</Shell>;
}
