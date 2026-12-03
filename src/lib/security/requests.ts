import "server-only";
import { createHmac } from "node:crypto";
import { privilegedDatabase } from "@/lib/database/server";
export function localMode() {
  const url = new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  );
  return (
    process.env.APP_ENV === "local" &&
    !process.env.VERCEL &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  );
}
export function assertOrigin(req: Request) {
  const expected = new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ).origin;
  if (req.headers.get("origin") !== expected)
    throw new Error("Invalid request origin.");
}
export async function rateLimit(
  identity: string,
  scope: string,
  maximum: number,
  seconds: number,
) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret && !localMode())
    throw new Error("Security configuration is missing.");
  const bucket = createHmac("sha256", secret ?? "local-only")
    .update(scope + ":" + identity)
    .digest("hex");
  const { data, error } = await privilegedDatabase().rpc("consume_rate", {
    bucket,
    maximum,
    seconds,
  });
  if (error || !data)
    throw new Error("Too many attempts. Please try again later.");
}
export async function verifyCaptcha(token: string) {
  if (localMode() && !process.env.TURNSTILE_SECRET_KEY) return;
  if (!process.env.TURNSTILE_SECRET_KEY || !token)
    throw new Error("Please complete the security check.");
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret: process.env.TURNSTILE_SECRET_KEY,
        response: token,
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  const result = await res.json();
  if (
    !result.success ||
    result.hostname !== new URL(process.env.NEXT_PUBLIC_APP_URL!).hostname
  )
    throw new Error("Security check failed. Please try again.");
}
