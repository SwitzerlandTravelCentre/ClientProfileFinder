import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processNotifications } from "@/lib/notifications/processor";
export const maxDuration = 60;
function matches(actual: string, expected: string) {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function authorized(req: Request, secret: string) {
  const bearer = req.headers.get("authorization");
  if (bearer !== null) return matches(bearer, "Bearer " + secret);

  // Supabase pg_net persists queued headers. Sign the timestamp so the
  // queue never receives the reusable bearer secret.
  const timestamp = req.headers.get("x-cron-timestamp") ?? "";
  const signature = req.headers.get("x-cron-signature") ?? "";
  if (!/^\d{10}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature))
    return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 120)
    return false;
  const expected = createHmac("sha256", secret)
    .update("clientprofilefinder-preview-notifications:" + timestamp)
    .digest("hex");
  return matches(signature, expected);
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !authorized(req, secret))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await processNotifications());
  } catch {
    return NextResponse.json(
      {
        error:
          "Notification processing unavailable; check server configuration.",
      },
      { status: 503 },
    );
  }
}
