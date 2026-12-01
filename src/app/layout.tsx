import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/globals.css";
import { session } from "@/lib/auth/session";
import { Logout } from "@/components/layout/Logout";
export const metadata: Metadata = {
  title: "Switzerland Client Profile Finder",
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
          Skip to content
        </a>
        <header>
          <nav aria-label="Main navigation">
            <Link href="/">
              <strong>Switzerland · Client Profile Finder</strong>
            </Link>
            <div className="actions">
              {user ? (
                <>
                  <Link href="/agent/clients">My Client Profiles</Link>
                  <Link href="/agent/account">My account</Link>
                  <Logout />
                </>
              ) : (
                <Link className="button secondary" href="/auth">
                  Travel Agent Login
                </Link>
              )}
            </div>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer>
          For professional travel agents. Your client, our Switzerland
          expertise. <Link href="/privacy">Privacy information</Link> ·{" "}
          <Link href="/sales">Staff access</Link>
        </footer>
      </body>
    </html>
  );
}
