import { expect, it } from "vitest";
import { validateEnvironment } from "@/config/environment";
const local = {
  APP_ENV: "local",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-public-key",
};
it("accepts explicitly isolated local configuration", () =>
  expect(validateEnvironment(local).APP_ENV).toBe("local"));
it("rejects a secret in the public key slot", () =>
  expect(() =>
    validateEnvironment({
      ...local,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_test",
    }),
  ).toThrow());
it("rejects insecure hosted origins", () =>
  expect(() =>
    validateEnvironment({ ...local, APP_ENV: "production" }),
  ).toThrow("HTTPS"));
it("rejects local adapters on a shared host or Vercel", () => {
  expect(() =>
    validateEnvironment({
      ...local,
      NEXT_PUBLIC_APP_URL: "https://example.test",
    }),
  ).toThrow("Local adapters");
  expect(() => validateEnvironment({ ...local, VERCEL: "1" })).toThrow(
    "Local adapters",
  );
});
