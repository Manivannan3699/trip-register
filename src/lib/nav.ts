"use client";
import { usePathname as nextPath, useRouter as nextRouter } from "next/navigation";
import { useMemo } from "react";
export { useSearchParams } from "next/navigation";
export const REFRESH = "trip-refresh";
export const usePathname = () => nextPath().replace(/(.)\/$/, "$1");
/** Same as Next's router, except that refresh() loads the data again from Supabase. */
export function useRouter() { const r = nextRouter(); return useMemo(() => ({ push: r.push, replace: r.replace, back: r.back, refresh: () => { dispatchEvent(new Event(REFRESH)); } }), [r]); }
export const rows = () => { try { return localStorage.getItem("trip-rows") ?? undefined; } catch { return undefined; } };
export const setRows = (n: string) => { try { localStorage.setItem("trip-rows", n); } catch {} };
