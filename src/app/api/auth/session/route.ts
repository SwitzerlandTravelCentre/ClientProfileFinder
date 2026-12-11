import { NextResponse } from "next/server";
import { configured, database } from "@/lib/database/server";
import { sessionStatus } from "@/lib/auth/session";
import { assertOrigin } from "@/lib/security/requests";
import type { SessionStatus } from "@/config/auth";

const expired = { remainingMs: 0, canExtend: false };

function respond(status: SessionStatus) {
  return NextResponse.json(status, {
    status: status.remainingMs > 0 ? 200 : 401,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function check(recordActivity: boolean) {
  try {
    if (!configured()) return respond(expired);
    const db = await database();
    const { data, error } = await db.auth.getUser();
    if (error && error.status && error.status >= 500)
      throw new Error("Auth service unavailable");
    if (!data.user) return respond(expired);
    const status = await sessionStatus(db, recordActivity);
    if (status.remainingMs === 0) await db.auth.signOut({ scope: "local" });
    return respond(status);
  } catch {
    return NextResponse.json(
      { error: "Unable to check the session." },
      { status: 503 },
    );
  }
}

export function GET() {
  return check(false);
}

export function POST(req: Request) {
  try {
    assertOrigin(req);
  } catch {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403 },
    );
  }
  return check(true);
}
