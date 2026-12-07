import { ui } from "@/config/ui";
import type { RequestUpdate } from "@/domain/models";
import {
  isRequestUpdateReviewed,
  requestDateText,
  updateLines,
} from "../services/presentation";
export function RequestHistory({
  updates,
  reviewedAt,
  framed = false,
  submittedAt,
}: {
  updates: RequestUpdate[];
  reviewedAt?: string | null;
  framed?: boolean;
  submittedAt?: string;
}) {
  const entries = updates.length ? (
    updates.map((u) => (
      <article className={framed ? "stack" : "card"} key={u.id}>
        <div className="actions">
          <strong>
            {u.update_type === "note_added"
              ? framed
                ? "Note from you"
                : ui.noteFromAgent
              : framed
                ? "Request changed by you"
                : ui.changedByAgent}
          </strong>{" "}
          <small className="muted">
            <time dateTime={u.created_at}>{requestDateText(u.created_at)}</time>
          </small>
        </div>
        <div className={framed ? "card" : undefined}>
          {updateLines(u).map((line, i) => (
            <p className="preserve" key={i}>
              {line}
            </p>
          ))}
        </div>
        {reviewedAt !== undefined && (
          <small className="muted">
            {isRequestUpdateReviewed(u, reviewedAt)
              ? ui.reviewed
              : framed
                ? "Awaiting our review"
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
          <small className="muted">
            Your notes and changes to this request.
          </small>
        )}
      </div>
      {framed ? (
        <div className="card stack">
          {entries}
          {submittedAt && updates.length > 0 && (
            <div className="actions">
              <strong>Request sent to us</strong>
              <small className="muted">
                <time dateTime={submittedAt}>
                  {requestDateText(submittedAt)}
                </time>
              </small>
            </div>
          )}
        </div>
      ) : (
        entries
      )}
    </section>
  );
}
