import { ui } from "@/config/ui";
import type { RequestUpdate } from "@/domain/models";
import { updateLines } from "../services/presentation";
export function RequestHistory({
  updates,
  reviewedAt,
  framed = false,
}: {
  updates: RequestUpdate[];
  reviewedAt?: string | null;
  framed?: boolean;
}) {
  const entries = updates.length ? (
    updates.map((u) => (
      <article className={framed ? undefined : "card"} key={u.id}>
        <p>
          <strong>
            {u.update_type === "note_added"
              ? ui.noteFromAgent
              : ui.changedByAgent}
          </strong>{" "}
          · {new Date(u.created_at).toLocaleString("en-GB")}
        </p>
        {updateLines(u).map((line, i) => (
          <p className="preserve" key={i}>
            {line}
          </p>
        ))}
        {reviewedAt !== undefined && (
          <small>
            {reviewedAt && Date.parse(u.created_at) <= Date.parse(reviewedAt)
              ? ui.reviewed
              : ui.awaitingReview}
          </small>
        )}
      </article>
    ))
  ) : (
    <div className="muted">{ui.noUpdatesYet}</div>
  );
  return (
    <section
      className={framed ? "stack" : undefined}
      aria-label={ui.updateHistory}
    >
      <div>
        <h2>{ui.updateHistory}</h2>
        {framed && (
          <small className="muted">Your notes and updates from us.</small>
        )}
      </div>
      {framed ? <div className="card stack">{entries}</div> : entries}
    </section>
  );
}
