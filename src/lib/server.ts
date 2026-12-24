import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabase } from "./supabase/server";
import type { Me, Permission } from "./types";

/** Messages written for people come from the database with these codes. Anything else is logged and hidden. */
export class UserError extends Error {}
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (await supabase()).rpc(fn, args);
  if (!error) return data as T;
  if (error.code === "P0001") throw new UserError(error.message);
  if (error.code === "42501") throw new UserError(error.message.startsWith("You") || error.message.startsWith("Only") ? error.message : "You do not have permission to do this.");
  if (error.code === "23503") throw new UserError("Choose a value from the list. New names are added on the Lists page.");
  if (error.code === "23505") throw new UserError("That already exists.");
  console.error(fn, error.code, error.message);
  throw new Error("The database could not complete this.");
}
export const getMe = cache(() => rpc<Me | null>("me"));
/** Every private page calls this first. The database checks permissions again on its own. */
export async function requirePage(permission?: Permission): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.status !== "active") redirect("/waiting");
  if (permission && !me.permissions.includes(permission)) redirect("/no-access");
  return me;
}
