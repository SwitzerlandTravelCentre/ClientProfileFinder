import type { ReactNode } from "react";
import { ui } from "@/config/ui";
import type { RequestUpdate } from "@/domain/models";
import {
  isRequestUpdateReviewed,
  requestDateText,
  updateLines,
} from "../services/presentation";
import styles from "./request-history.module.css";

function TimelineEntry({
  kind,
  children,
}: {
  kind: "note_added" | "details_changed" | "submitted";
  children: ReactNode;
}) {
  return (
    <li className={styles.entry}>
      <span
        className={kind === "submitted" ? styles.submitted : styles.marker}
        aria-hidden="true"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {kind === "note_added" && <path d="M5 4h14v11l-5 5H5z M14 20v-5h5" />}
          {kind === "details_changed" && (
            <path d="m16 4 4 4-11 11-5 1 1-5L16 4Z M13 7l4 4" />
          )}
          {kind === "submitted" && <path d="m5 12 4 4 10-9" />}
        </svg>
      </span>
      {children}
    </li>
  );
}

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
    updates.map((u) => {
      const entry = (
        <article className={framed ? styles.content : "card"} key={u.id}>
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
              <time dateTime={u.created_at}>
                {requestDateText(u.created_at)}
              </time>
            </small>
          </div>
          <div className={framed ? `card ${styles.entryCard}` : undefined}>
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
      );
      return framed ? (
        <TimelineEntry key={u.id} kind={u.update_type}>
          {entry}
        </TimelineEntry>
      ) : (
        entry
      );
    })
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
        <div className="card">
          {updates.length > 0 ? (
            <ol role="list">
              {entries}
              {submittedAt && (
                <TimelineEntry kind="submitted">
                  <div className="actions">
                    <strong>Request sent to us</strong>
                    <small className="muted">
                      <time dateTime={submittedAt}>
                        {requestDateText(submittedAt)}
                      </time>
                    </small>
                  </div>
                </TimelineEntry>
              )}
            </ol>
          ) : (
            entries
          )}
        </div>
      ) : (
        entries
      )}
    </section>
  );
}
