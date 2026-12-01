import Link from "next/link";
export default function NotFound() {
  return (
    <section>
      <h1>This record could not be found.</h1>
      <p>It may be unavailable or belong to a different account.</p>
      <Link href="/agent/clients">My Client Profiles</Link>
    </section>
  );
}
