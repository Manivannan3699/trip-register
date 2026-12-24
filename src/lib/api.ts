"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "./types";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const configured = !!url && !!key;
export const siteUrl = () => location.origin + (process.env.NEXT_PUBLIC_BASE_PATH ?? "");

/** "Keep me signed in" off: the session lives in this tab only. */
export const setRemember = (on: boolean) => localStorage.setItem("trip-remember", on ? "1" : "0");
const storage = {
  getItem: (k: string) => sessionStorage.getItem(k) ?? localStorage.getItem(k),
  setItem: (k: string, v: string) => { const [a, b] = localStorage.getItem("trip-remember") === "0" ? [sessionStorage, localStorage] : [localStorage, sessionStorage]; a.setItem(k, v); b.removeItem(k); },
  removeItem: (k: string) => { sessionStorage.removeItem(k); localStorage.removeItem(k); },
};
let client: SupabaseClient | undefined;
/** Links in emails are often opened in another app's browser, so they carry the session themselves ("implicit") instead of needing the browser that asked. */
export const supabase = () => (client ??= createClient(url, key, { auth: { storage, flowType: "implicit", detectSessionInUrl: true } }));

/** Messages written for people come from the database with these codes. Anything else is hidden behind a general one. */
export class UserError extends Error {}
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (!error) return data as T;
  if (error.code === "P0001") throw new UserError(error.message);
  if (error.code === "42501") throw new UserError(error.message.startsWith("You") || error.message.startsWith("Only") ? error.message : "You do not have permission to do this.");
  if (error.code === "23503") throw new UserError("Choose a value from the list. New names are added on the Lists page.");
  if (error.code === "23505") throw new UserError("That already exists.");
  if (error.code === "23514") throw new UserError("One of the values is too long or not allowed.");
  console.warn(fn, error.code, error.message);
  throw new Error("The database could not complete this.");
}
export async function getMe(): Promise<Me | null> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) return null;
  // the session on this device may have been ended elsewhere, so ask Supabase
  const { data: u, error } = await supabase().auth.getUser();
  if (!u.user) { if (error?.status && error.status < 500) { await supabase().auth.signOut({ scope: "local" }); return null; } throw new Error("offline"); }
  return rpc<Me | null>("me");
}
