import { defineConfig, devices } from "@playwright/test";
const fixture = process.env.FLOW_FIXTURE === "1";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  expect: { timeout: fixture ? 15000 : 5000 },
  reporter: "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  workers: fixture ? 1 : undefined,
  webServer: [
    ...(fixture
      ? [
          {
            command: "node tests/support/supabase-fixture.mjs",
            url: "http://127.0.0.1:54329/health",
            reuseExistingServer: false,
            timeout: 60000,
          },
        ]
      : []),
    {
      command: "npm run dev -- --hostname 127.0.0.1",
      url: "http://localhost:3000",
      reuseExistingServer: fixture ? false : !process.env.CI,
      env: fixture
        ? {
            APP_ENV: "local",
            NEXT_PUBLIC_APP_URL: "http://localhost:3000",
            NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
            SUPABASE_SECRET_KEY: "sb_secret_fixture",
            NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
            TURNSTILE_SECRET_KEY: "",
          }
        : undefined,
      timeout: 120000,
    },
  ],
});
