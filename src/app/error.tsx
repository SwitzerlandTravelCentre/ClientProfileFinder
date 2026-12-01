"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="card">
      <h1>We couldn&apos;t load this page.</h1>
      <p>Please try again. Your saved information is retained.</p>
      <button onClick={reset}>Try again</button>
    </section>
  );
}
