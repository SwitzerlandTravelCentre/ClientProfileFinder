import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { processNotifications } from "@/lib/notifications/processor";
export const maxDuration = 60;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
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
