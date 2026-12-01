import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStaff();
  return (
    <div className="stack">
      <nav className="card actions" aria-label="Sales navigation">
        <Link href="/sales">Sales overview</Link>
        <Link href="/sales/agents">Travel Agents</Link>
        <Link href="/sales/opportunities">Opportunities</Link>
        <Link href="/sales/requests">Requests</Link>
        <Link href="/sales/staff">Staff</Link>
      </nav>
      {children}
    </div>
  );
}
