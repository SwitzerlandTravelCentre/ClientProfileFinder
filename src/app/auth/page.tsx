import { ui } from "@/config/ui";
import { AuthForm } from "@/features/auth/components/AuthForm";
import { configured } from "@/lib/database/server";
export default async function Auth({
  searchParams,
}: {
  searchParams: Promise<{ pending?: string; next?: string; disabled?: string }>;
}) {
  const p = await searchParams;
  const next = p.next?.startsWith("/sales") ? "/sales" : "/agent/clients";
  return (
    <div className="narrow stack">
      {!configured() && (
        <p className="notice">{ui.loginIsCurrentlyUnavailablePleaseTryAgain}</p>
      )}
      {p.disabled && (
        <p className="error">{ui.yourStaffAccessIsDisabledContactYour}</p>
      )}
      <AuthForm pending={p.pending === "1"} next={next} />
    </div>
  );
}
