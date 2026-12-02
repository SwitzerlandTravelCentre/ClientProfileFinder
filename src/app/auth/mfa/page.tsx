import { ui } from "@/config/ui";
import { redirect } from "next/navigation";
import { database } from "@/lib/database/server";
import { session } from "@/lib/auth/session";
import { MfaForm } from "@/features/auth/components/MfaForm";
export default async function Mfa() {
  const user = await session();
  if (!user) redirect("/auth?next=/sales");
  const db = await database();
  const { data: s } = await db
    .from("staff_users")
    .select("id")
    .eq("auth_user_id", user.id)
    .eq("active", true)
    .maybeSingle();
  if (!s) redirect("/agent/clients");
  const { data } = await db.auth.mfa.listFactors();
  return (
    <div className="narrow">
      <h1>{ui.secureSalesAccess}</h1>
      <MfaForm factor={data?.totp.find((f) => f.status === "verified")?.id} />
    </div>
  );
}
