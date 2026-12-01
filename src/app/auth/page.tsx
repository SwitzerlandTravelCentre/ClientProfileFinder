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
      <h1>Travel Agent Login</h1>
      <p>
        New and returning agents can use their professional email to sign in.
      </p>
      {!configured() && (
        <p className="notice">
          Account features need Supabase configuration. See the local setup
          instructions in the README.
        </p>
      )}
      {p.disabled && (
        <p className="error">
          Your staff access is disabled. Contact your administrator.
        </p>
      )}
      <AuthForm pending={p.pending === "1"} next={next} />
    </div>
  );
}
