"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/format";
import type { Permission } from "@/lib/types";
import { useCan } from "./shell";
const TABS: [string, string, Permission][] = [["/admin/users", "Users", "users.manage"], ["/admin/roles", "Permissions", "users.manage"], ["/admin/audit-logs", "Audit log", "audit.view"], ["/admin/system-settings", "System settings", "settings.manage"]];
export function AdminTabs() { const path = usePathname(), can = useCan(); return <nav aria-label="Admin" className="mb-5 flex gap-1 overflow-x-auto border-b">{TABS.filter((t) => can(t[2])).map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className={cn("whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 font-medium text-soft hover:text-ink", path === h && "border-primary text-ink")}>{l}</Link>)}</nav>; }
