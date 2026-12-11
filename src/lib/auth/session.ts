import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { configured, database } from "@/lib/database/server";
import type { SessionStatus } from "@/config/auth";

export async function sessionStatus(
  db: Awaited<ReturnType<typeof database>>,
  recordActivity = false,
): Promise<SessionStatus> {
  const { data, error } = await db.rpc("app_session_status", {
    record_activity: recordActivity,
  });
  if (
    error ||
    typeof data?.remainingMs !== "number" ||
    typeof data.canExtend !== "boolean"
  ) {
    throw new Error("Unable to check the session.");
  }
  return data;
}

export async function activeUser(db: Awaited<ReturnType<typeof database>>) {
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user || (await sessionStatus(db)).remainingMs === 0) return null;
  return user;
}
export const session = cache(async () =>
  configured() ? activeUser(await database()) : null,
);
export async function requireAgent() {
  const user = await session();
  if (!user) redirect("/auth");
  const db = await database();
  const { data: staff } = await db
    .from("staff_users")
    .select("active")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (staff) {
    const { data: allowed } = await db.rpc("can_access_staff");
    redirect(allowed ? "/sales" : "/auth?disabled=1");
  }
  const { error } = await db.rpc("ensure_agent");
  if (error) throw new Error("Unable to initialise your agent workspace.");
  return db;
}
export async function requireStaff() {
  const user = await session();
  if (!user) redirect("/auth?next=/sales");
  const db = await database();
  const { data: allowed } = await db.rpc("can_access_staff");
  if (!allowed) redirect("/agent/clients");
  const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/auth/mfa");
  return db;
}
