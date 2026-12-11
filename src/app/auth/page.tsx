import { ui } from "@/config/ui";
import { AuthForm } from "@/features/auth/components/AuthForm";
import { configured } from "@/lib/database/server";
export default async function Auth({
  searchParams,
}: {
  searchParams: Promise<{
    pending?: string;
    next?: string;
    disabled?: string;
    expired?: string;
  }>;
}) {
  const p = await searchParams;
  const next = p.next?.startsWith("/sales") ? "/sales" : "/agent/clients";
  return (
    <div className="stack">
      {!configured() && (
        <p className="notice">{ui.loginIsCurrentlyUnavailablePleaseTryAgain}</p>
      )}
      {p.disabled && (
        <p className="error">{ui.yourStaffAccessIsDisabledContactYour}</p>
      )}
      {p.expired === "1" && (
        <p className="notice" role="status">
          Your session expired. Please sign in again.
        </p>
      )}
      <AuthForm pending={p.pending === "1"} next={next} />
    </div>
  );
}
