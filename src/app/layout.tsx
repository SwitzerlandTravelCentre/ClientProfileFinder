import { ui } from "@/config/ui";
import { content } from "@/config/content";
import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/globals.css";
import { session } from "@/lib/auth/session";
import { Logout } from "@/components/layout/Logout";
export const metadata: Metadata = {
  title: content.brand,
  description:
    "A professional workspace for travel agents and their clients' Switzerland preferences.",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await session();
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip">
          {ui.skipToContent}
        </a>
        <header>
          <nav aria-label={ui.mainNavigation}>
            <Link href="/">
              <strong>{content.brand}</strong>
            </Link>
            <div className="actions">
              {user ? (
                <>
                  <Link href="/agent/clients">{ui.myClients}</Link>
                  <Link href="/agent/account">{ui.myAccount}</Link>
                  <Logout />
                </>
              ) : (
                <Link className="button secondary" href="/auth">
                  {ui.logIn}
                </Link>
              )}
            </div>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer>
          <Link href="/privacy">{ui.privacy}</Link> ·{" "}
          <Link href="/sales">{ui.staffAccess}</Link>
        </footer>
      </body>
    </html>
  );
}
