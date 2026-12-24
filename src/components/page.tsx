"use client";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "@/lib/nav";
import { cn } from "@/lib/format";
import type { Me, Permission } from "@/lib/types";
import { useMe } from "./shell";
import { Button, Empty } from "./ui";

export function Redirect({ to }: { to: string }) { const r = useRouter(); useEffect(() => r.replace(to), [r, to]); return null; }
export function Loading() { return <div role="status" aria-label="Loading" className="animate-pulse space-y-4"><div className="h-8 w-48 rounded-lg bg-hover" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-xl bg-hover" />)}</div><div className="h-80 rounded-xl bg-hover" /></div>; }
export function Failed({ retry }: { retry: () => void }) { return <Empty title="This page could not load"><p>Check your connection and try again. Nothing you saved is lost.</p><Button variant="primary" className="mt-4" onClick={retry}>Try again</Button></Empty>; }

/** A private page: checks the permission, loads its data, and shows the old content until the new content is ready. The database enforces the same permissions. */
export function page(title: string, need: Permission | null, load: (me: Me, q: Record<string, string>) => Promise<ReactNode>) {
  function Inner() {
    const me = useMe(), router = useRouter(), q = useSearchParams().toString(), turn = useRef(0);
    const [view, setView] = useState<ReactNode>(null), [state, setState] = useState<"loading" | "ready" | "failed">("loading");
    const allowed = !need || me.permissions.includes(need);
    useEffect(() => { document.title = `${title} · ${me.settings.business_name}`; }, [me]);
    useEffect(() => {
      if (!allowed) return;
      const mine = ++turn.current; setState("loading");
      load(me, Object.fromEntries(new URLSearchParams(q))).then((v) => { if (mine === turn.current) { setView(v); setState("ready"); } }, () => { if (mine === turn.current) setState("failed"); });
      return () => { turn.current++; };
    }, [me, q, allowed]);
    if (!allowed) return <Redirect to="/no-access" />;
    if (state === "failed") return <Failed retry={router.refresh} />;
    if (!view) return <Loading />;
    return <div className={cn("transition-opacity delay-150", state === "loading" && "opacity-60")} aria-busy={state === "loading"}>{view}</div>;
  }
  return function Page() { return <Suspense fallback={<Loading />}><Inner /></Suspense>; };
}
