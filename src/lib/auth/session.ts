import "server-only";
import { redirect } from "next/navigation";
import { configured, database } from "@/lib/database/server";
export async function session() {
  if (!configured()) return null;
  const db = await database();
  const {
    data: { user },
  } = await db.auth.getUser();
  return user;
}
export async function requireAgent() {
  const user = await session();
  if (!user) redirect("/auth");
  const db = await database();
  const { data: staff } = await db
    .from("staff_users")
    .select("active")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (staff) redirect(staff.active ? "/sales" : "/auth?disabled=1");
  const { error } = await db.rpc("ensure_agent");
  if (error) throw new Error("Unable to initialise your agent workspace.");
  return db;
}
export async function requireStaff() {
  const user = await session();
  if (!user) redirect("/auth?next=/sales");
  const db = await database();
  const { data } = await db
    .from("staff_users")
    .select("*")
    .eq("auth_user_id", user.id)
    .eq("active", true)
    .maybeSingle();
  if (!data) redirect("/agent/clients");
  const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/auth/mfa");
  return db;
}
