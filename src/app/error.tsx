"use client";
import { ui } from "@/config/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="card">
      <h1>{ui.weCouldnTLoadThisPage}</h1>
      <p>{ui.pleaseTryAgainYourSavedInformationIs}</p>
      <button onClick={reset}>{ui.tryAgain}</button>
    </section>
  );
}
