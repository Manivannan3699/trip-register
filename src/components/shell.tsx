"use client";
import { BarChart3, Bell, ClipboardCheck, FileDown, FileUp, LayoutDashboard, ListChecks, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, ReceiptText, Search, Settings, ShieldCheck, Sun, Table2, Truck, User, X, FileText } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "@/lib/nav";
import { useTheme } from "next-themes";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { signOut } from "@/app/actions";
import { cn } from "@/lib/format";
import { supabase } from "@/lib/api";
import { ROLES, type Me, type Permission } from "@/lib/types";
import { IconButton, LinkButton } from "./ui";

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext)!;
export const useCan = () => { const me = useMe(); return (p: Permission) => me.permissions.includes(p); };

const NAV: { href: string; label: string; icon: typeof Truck; need: Permission }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, need: "trips.view" }, { href: "/records", label: "Trips", icon: Table2, need: "trips.view" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, need: "reports.view" }, { href: "/reports", label: "Reports", icon: FileText, need: "reports.view" },
  ...(process.env.NEXT_PUBLIC_INVOICE_URL ? [{ href: "/invoice", label: "Invoice", icon: ReceiptText, need: "trips.export" as const }] : []),
  { href: "/data-quality", label: "Data quality", icon: ClipboardCheck, need: "reports.view" }, { href: "/import", label: "Import", icon: FileUp, need: "trips.import" },
  { href: "/export", label: "Export", icon: FileDown, need: "trips.export" }, { href: "/lists", label: "Lists", icon: ListChecks, need: "lists.manage" },
  { href: "/admin", label: "Admin", icon: ShieldCheck, need: "users.manage" },
];

export function Shell({ me, children }: { me: Me; children: ReactNode }) {
  const path = usePathname(), router = useRouter(), { resolvedTheme, setTheme } = useTheme();
  const [drawer, setDrawer] = useState(false), [slim, setSlim] = useState(false), [menu, setMenu] = useState(false);
  const can = (p: Permission) => me.permissions.includes(p);
  useEffect(() => { try { setSlim(localStorage.getItem("trip-slim") === "1"); } catch {} }, []);
  useEffect(() => { setDrawer(false); setMenu(false); }, [path]);
  useIdle(me.settings.idle_minutes); useLive(me.id);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input,textarea,select,[role=dialog]")) return;
      if (e.key === "n" && can("trips.create")) { e.preventDefault(); router.push("/data-entry"); }
      if (e.key === "/") { e.preventDefault(); const s = document.getElementById("search"); if (s) s.focus(); else router.push("/records"); }
    };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  });
  const links = NAV.filter((n) => can(n.need));
  const nav = (compact: boolean) => <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">{links.map(({ href, label, icon: Icon }) => {
    const on = path === href || path.startsWith(href + "/");
    return <Link key={href} href={href} aria-current={on ? "page" : undefined} title={compact ? label : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-slate-300 transition-colors hover:bg-white/10 hover:text-white md:min-h-10", on && "bg-primary text-white hover:bg-primary", compact && "justify-center px-0")}><Icon className="size-[18px] shrink-0" aria-hidden />{compact ? <span className="sr-only">{label}</span> : label}</Link>;
  })}</nav>;
  const brand = (compact: boolean) => <Link href="/dashboard" className={cn("flex h-14 items-center gap-2.5 px-5 font-semibold text-white", compact && "justify-center px-0")}><Truck className="size-5 shrink-0 text-[#22d3ee]" aria-hidden />{compact ? <span className="sr-only">{me.settings.business_name}</span> : <span className="truncate">{me.settings.business_name}</span>}</Link>;
  return <MeContext.Provider value={me}><div className="flex min-h-dvh">
    <aside className={cn("no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-[#0f172a] lg:flex", slim ? "w-16" : "w-60")}>
      {brand(slim)}{nav(slim)}
      <button type="button" onClick={() => { setSlim(!slim); try { localStorage.setItem("trip-slim", slim ? "0" : "1"); } catch {} }} className="m-3 flex h-10 items-center justify-center gap-2 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white" aria-label={slim ? "Widen the menu" : "Narrow the menu"}>{slim ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" />Collapse</>}</button>
    </aside>
    {drawer && <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Menu"><button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-950/60" onClick={() => setDrawer(false)} /><aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-[#0f172a]"><div className="flex items-center justify-between pr-2">{brand(false)}<IconButton label="Close menu" onClick={() => setDrawer(false)} className="text-slate-300 hover:bg-white/10 hover:text-white"><X /></IconButton></div>{nav(false)}</aside></div>}
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="no-print sticky top-0 z-40 flex h-14 items-center gap-1.5 border-b bg-card px-3 md:px-6">
        <IconButton label="Open menu" className="lg:hidden" onClick={() => setDrawer(true)}><Menu /></IconButton>
        <form role="search" className="relative min-w-0 flex-1 md:max-w-sm" onSubmit={(e) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get("q") ?? "").trim(); router.push(q ? `/records?q=${encodeURIComponent(q)}` : "/records"); }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-soft" aria-hidden /><input id="search" name="q" type="search" aria-label="Search trips" placeholder="Search vehicle, place, LLR" className="h-10 w-full rounded-lg border bg-bg pl-9 pr-3 md:h-9" />
        </form><div className="ml-auto" />
        {can("trips.create") && path !== "/data-entry" && <LinkButton href="/data-entry" variant="primary" aria-label="Add trip" title="Shortcut: N"><Plus className="size-4" aria-hidden /><span className="hidden sm:inline">Add trip</span></LinkButton>}
        <IconButton label="Switch light or dark mode" className="hidden sm:inline-flex" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}><Sun className="hidden dark:block" /><Moon className="dark:hidden" /></IconButton>
        <Link href="/notifications" aria-label={`Notifications, ${me.unread} unread`} className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-soft hover:bg-hover md:size-8"><Bell className="size-4" />{me.unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white">{me.unread > 9 ? "9+" : me.unread}</span>}</Link>
        <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }} onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
          <button type="button" aria-expanded={menu} aria-label="Your account" onClick={() => setMenu(!menu)} className="flex size-9 items-center justify-center rounded-full bg-[#0f172a] text-sm font-semibold text-white dark:bg-primary">{(me.full_name || me.email)[0].toUpperCase()}</button>
          {menu && <div className="pop absolute right-0 mt-2 w-60 rounded-xl border bg-card p-1.5 shadow-lg"><div className="border-b px-3 pb-2.5 pt-1.5"><p className="truncate font-medium">{me.full_name || me.email}</p><p className="text-[13px] text-soft">{ROLES[me.role]}</p></div>
            {[["/profile", "Profile and password", User], ["/settings", "Display settings", Settings]].map(([h, l, I]) => { const Icon = I as typeof User; return <Link key={h as string} href={h as string} className="mt-1 flex min-h-10 items-center gap-2.5 rounded-lg px-3 hover:bg-hover"><Icon className="size-4 text-soft" aria-hidden />{l as string}</Link>; })}
            <button type="button" onClick={() => void signOut()} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 hover:bg-hover"><LogOut className="size-4 text-soft" aria-hidden />Sign out</button></div>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
    </div></div></MeContext.Provider>;
}

/** Signs out after the time set in System settings. Activity in any tab counts. */
function useIdle(minutes: number) {
  useEffect(() => {
    let last = Date.now();
    const seen = () => { if (Date.now() - last > 5000) { last = Date.now(); try { localStorage.setItem("trip-seen", String(last)); } catch {} } };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => addEventListener(e, seen, { passive: true, capture: true }));
    const timer = setInterval(() => { let other = 0; try { other = Number(localStorage.getItem("trip-seen")); } catch {} if (Date.now() - Math.max(last, other) > minutes * 60_000) { clearInterval(timer); void signOut(true); } }, 15_000);
    return () => { clearInterval(timer); events.forEach((e) => removeEventListener(e, seen, { capture: true })); };
  }, [minutes]);
}
/** Refreshes the page when someone else changes trips. Also refreshes when you come back to the tab, in case the live link dropped. */
function useLive(me: string) {
  const router = useRouter(), timer = useRef<ReturnType<typeof setTimeout>>(undefined), changed = useRef(0);
  useEffect(() => {
    const client = supabase(); let hidden = 0;
    const soon = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { router.refresh(); if (changed.current) toast.info(`${changed.current === 1 ? "A trip was" : `${changed.current} trips were`} changed by someone else`, { id: "live" }); changed.current = 0; }, 1500); };
    const channel = client.channel("trips")
      .on("postgres_changes", { event: "*", schema: "public", table: "trips" }, (p) => { if ((p.new as { updated_by?: string }).updated_by !== me) { changed.current++; soon(); } })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${me}` }, (p) => { toast((p.new as { title: string }).title); soon(); });
    channel.subscribe();
    const back = () => { if (document.hidden) hidden = Date.now(); else if (hidden && Date.now() - hidden > 60_000) router.refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(timer.current); document.removeEventListener("visibilitychange", back); void client.removeChannel(channel); };
  }, [me, router]);
}
