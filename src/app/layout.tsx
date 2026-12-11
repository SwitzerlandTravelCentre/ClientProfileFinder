import { ui } from "@/config/ui";
import { content } from "@/config/content";
import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/globals.css";
import { session } from "@/lib/auth/session";
import { Logout } from "@/components/layout/Logout";
import { SessionTimeout } from "@/features/auth/components/SessionTimeout";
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
          <nav
            className="page-container actions"
            aria-label={ui.mainNavigation}
          >
            <Link className="brand" href="/" aria-label={content.brand}>
              <span className="brand-mark" aria-hidden="true">
                +
              </span>
              <strong>STC Signature</strong>
              <span className="brand-divider" aria-hidden="true">
                /
              </span>
              <span>Client Finder</span>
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
        <main id="main" className="page-container">
          {user && <SessionTimeout />}
          {children}
        </main>
        <footer>
          <div className="page-container actions">
            <span>{content.footerTagline}</span>
            <div className="actions footer-links">
              <Link href="/privacy">{ui.privacy}</Link>
              <Link className="staff-login" href="/auth?next=/sales">
                {ui.staffLogin}
              </Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
