import { defineConfig } from "@playwright/test";
const env = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test" };
export default defineConfig({
  testDir: "tests/e2e", workers: 1, timeout: 60_000, expect: { timeout: 10_000 }, use: { baseURL: "http://localhost:3100/trip-register/", trace: "retain-on-failure", launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  webServer: [
    { command: "node tests/local/server.mjs", url: "http://127.0.0.1:54321/test/mails", reuseExistingServer: false },
    { command: "npm run build && node tests/local/pages.mjs", url: "http://localhost:3100/trip-register/login/", env, timeout: 240_000, reuseExistingServer: false },
  ],
});
