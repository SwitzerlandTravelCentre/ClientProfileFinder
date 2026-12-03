import { ui } from "@/config/ui";
import type { RequestUpdate } from "@/domain/models";
import { updateLines } from "../services/presentation";
export function RequestHistory({
  updates,
  reviewedAt,
}: {
  updates: RequestUpdate[];
  reviewedAt?: string | null;
}) {
  return (
    <section>
      <h2>{ui.updateHistory}</h2>
      {updates.length ? (
        updates.map((u) => (
          <article className="card" key={u.id}>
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
                {reviewedAt &&
                Date.parse(u.created_at) <= Date.parse(reviewedAt)
                  ? ui.reviewed
                  : ui.awaitingReview}
              </small>
            )}
          </article>
        ))
      ) : (
        <p>{ui.noUpdatesYet}</p>
      )}
    </section>
  );
}
