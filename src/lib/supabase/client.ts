"use client";
import { createBrowserClient } from "@supabase/ssr";
import { env } from "./cookies";
/** Only used for live updates. All reads and writes go through the server. */
export const browserClient = () => { const { url, key } = env(); return createBrowserClient(url, key, { auth: { autoRefreshToken: false, detectSessionInUrl: false } }); };
