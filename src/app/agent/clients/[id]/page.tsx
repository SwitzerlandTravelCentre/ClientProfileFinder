import type { CSSProperties } from "react";
import Link from "next/link";
import { ClientSavedNotice } from "@/features/client-profiles/components/ClientSavedNotice";
import { ui } from "@/config/ui";
import { content } from "@/config/content";
import {
  getClientProfile,
  getClientRequests,
} from "@/features/client-profiles/services/profiles";
import { activeDescription } from "@/domain/models";
import { requestStatuses } from "@/domain/statuses";
import { isKnown, sliders } from "@/features/preference-finder/config/sliders";
import {
  timingText,
  travellerText,
} from "@/features/requests/services/presentation";
import styles from "./detail.module.css";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Zurich",
});

function DateLabel({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value))}</time>;
}

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const p = await getClientProfile(id);
  const requests = await getClientRequests(id);
  const base = "/agent/clients/" + id;
  return (
    <div className={styles.detail}>
      <Link
        className="back-link"
        href="/agent/clients"
        aria-label={content.back}
      >
        <span aria-hidden="true">← </span>My Clients
      </Link>
      <ClientSavedNotice key={id} />
      <div className={`page-heading ${styles.profile}`}>
        <div className="client-heading">
          <h1>{p.display_name}</h1>
          <Link
            className={styles.pencil}
            href={base + "/edit?focus=name"}
            aria-label={ui.editClientName}
            title={ui.editClientName}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="m16 3 5 5-12 12-6 1 1-6L16 3Z" />
              <path d="m13 6 5 5" />
            </svg>
          </Link>
        </div>
        <div className={styles.row}>
          <p className={styles.metadata}>
            Added <DateLabel value={p.created_at} />
            {" · "}
            {requests.length} {requests.length === 1 ? "request" : "requests"}
            {" · "}Last updated <DateLabel value={p.updated_at} />
          </p>
          {p.status === "active" && (
            <Link
              className="button secondary"
              href={base + "/requests/new?type=consultation"}
            >
              {ui.discussClient}
            </Link>
          )}
        </div>
      </div>

      <section className={styles.section} aria-labelledby="client-preferences">
        <div className={styles.row}>
          <div>
            <h2 id="client-preferences">Travel Preferences</h2>
            <p className={styles.caption}>From your sliders</p>
          </div>
          <Link className="button secondary" href={base + "/edit#preferences"}>
            {content.editPreferences}
          </Link>
        </div>
        <div className="card">
          <div className={styles.summary}>
            <p className="preserve">
              {activeDescription(p) || content.emptyPreferences}
            </p>
            {p.notes && <p className="preserve">{p.notes}</p>}
          </div>
          <ul className={styles.preferences}>
            {sliders
              .filter((slider) => slider.enabled)
              .map((slider) => {
                const answer = p.slider_answers[slider.id];
                const known = isKnown(answer);
                const value = answer?.value ?? 50;
                const label = !known
                  ? content.finderLabels.unknown
                  : value < 35
                    ? slider.left
                    : value > 65
                      ? slider.right
                      : content.finderLabels.balanced;
                return (
                  <li key={slider.id}>
                    <div className={styles.preferenceHeading}>
                      <strong>{slider.label}</strong>
                      <span>{label}</span>
                    </div>
                    <div className={styles.track} aria-hidden="true">
                      {known && (
                        <span
                          style={{ "--position": value + "%" } as CSSProperties}
                        />
                      )}
                    </div>
                    <div className={styles.endpoints} aria-hidden="true">
                      <span>{slider.left}</span>
                      <span>{slider.right}</span>
                    </div>
                  </li>
                );
              })}
          </ul>
        </div>
      </section>

      <section
        className={styles.section}
        id="requests"
        aria-labelledby="travel-requests"
      >
        <h2 id="travel-requests">Travel Requests</h2>
        <p className={styles.caption}>Travel requests you sent us.</p>
        {requests.length ? (
          <div className={styles.requests}>
            {requests.map((r) => (
              <article className={`card ${styles.request}`} key={r.id}>
                <div>
                  <div className={styles.requestHeading}>
                    <h3>
                      <Link href={base + "/requests/" + r.id}>
                        {r.request_number}
                      </Link>
                    </h3>
                    <span className={`badge ${styles.requestStatus}`}>
                      {requestStatuses[r.status]}
                    </span>
                  </div>
                  <p className={styles.metadata}>
                    {timingText(r.travel_timing_type, r.travel_timing_details)}
                    {" · "}
                    {ui.travellers2}
                    {travellerText(r.traveller_count_category)}
                    {" · "}Sent <DateLabel value={r.created_at} />
                  </p>
                  {r.changes_pending_review && <p>{content.pendingReview}</p>}
                </div>
                <Link
                  className={`button secondary ${styles.requestDetails}`}
                  href={base + "/requests/" + r.id}
                >
                  {ui.viewRequestDetails} <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.caption}>{ui.noRequestsYet}</p>
        )}
        {p.status === "active" && (
          <Link
            className={`button ${styles.startRequest}`}
            href={base + "/requests/new"}
          >
            {content.startRequest} <span aria-hidden="true">→</span>
          </Link>
        )}
      </section>
    </div>
  );
}
