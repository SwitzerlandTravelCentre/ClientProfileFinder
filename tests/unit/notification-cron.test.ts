import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/notifications/route";
import { processNotifications } from "@/lib/notifications/processor";

vi.mock("@/lib/notifications/processor", () => ({
  processNotifications: vi.fn().mockResolvedValue({ sent: 0, failed: 0 }),
}));

const secret = "preview-cron-test-secret";
const url = "https://preview.example.test/api/cron/notifications";
function signedHeaders(timestamp: string) {
  return {
    "x-cron-timestamp": timestamp,
    "x-cron-signature": createHmac("sha256", secret)
      .update("clientprofilefinder-preview-notifications:" + timestamp)
      .digest("hex"),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("accepts a fresh scheduler signature and the Vercel bearer token", async () => {
  vi.stubEnv("CRON_SECRET", secret);
  const timestamp = String(Math.floor(Date.now() / 1000));
  for (const headers of [
    signedHeaders(timestamp),
    { authorization: `Bearer ${secret}` },
  ]) {
    expect((await GET(new Request(url, { headers }))).status).toBe(200);
  }
  expect(processNotifications).toHaveBeenCalledTimes(2);
});

it("rejects expired signatures, changed timestamps and unsigned requests", async () => {
  vi.stubEnv("CRON_SECRET", secret);
  const now = Math.floor(Date.now() / 1000);
  const stale = signedHeaders(String(now - 121));
  for (const headers of [
    stale,
    { ...stale, "x-cron-timestamp": String(now) },
    {},
  ]) {
    expect((await GET(new Request(url, { headers }))).status).toBe(401);
  }
  expect(processNotifications).not.toHaveBeenCalled();
});
