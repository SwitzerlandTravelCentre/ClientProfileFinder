import { ui } from "@/config/ui";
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
      <nav className="sales-nav actions" aria-label={ui.salesNavigation}>
        <Link href="/sales">{ui.salesOverview}</Link>
        <Link href="/sales/agents">{ui.travelAgents}</Link>
        <Link href="/sales/opportunities">{ui.savedClients}</Link>
        <Link href="/sales/requests">{ui.requests}</Link>
        <Link href="/sales/staff">{ui.staff}</Link>
      </nav>
      {children}
    </div>
  );
}
