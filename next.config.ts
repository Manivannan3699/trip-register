import type { NextConfig } from "next";
import site from "./site.config.json";
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || site.supabaseUrl).trim().replace(/\/+$/, ""), key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || site.supabaseAnonKey).trim();
// This key is visible to everyone who opens the site. Stop the build if it is the secret one.
const role = key.startsWith("eyJ") ? JSON.parse(Buffer.from(key.split(".")[1] ?? "e30", "base64url").toString()).role : "";
if (key.startsWith("sb_secret_") || role === "service_role") throw new Error("site.config.json contains the SECRET Supabase key. Replace it with the anon / publishable key, and create a new secret key in Supabase because this one is now exposed.");
const basePath = process.env.BASE_PATH ?? "/trip-register"; // the repository name, as in https://NAME.github.io/trip-register/
const config: NextConfig = { output: "export", trailingSlash: true, basePath, env: { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key, NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_INVOICE_URL: site.invoiceUrl } };
export default config;
