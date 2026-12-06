import { ClientSavedNotice } from "@/features/client-profiles/components/ClientSavedNotice";
import { ui } from "@/config/ui";
import Link from "next/link";
import {
  getClientProfile,
  getClientRequests,
} from "@/features/client-profiles/services/profiles";
import { activeDescription } from "@/domain/models";
import { requestStatuses } from "@/domain/statuses";
import { content } from "@/config/content";
import {
  timingText,
  travellerText,
} from "@/features/requests/services/presentation";
export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const p = await getClientProfile(id);
  const rs = await getClientRequests(id);
  const base = "/agent/clients/" + id;
  return (
    <div className="stack">
      <Link href="/agent/clients">{content.back}</Link>
      <ClientSavedNotice key={id} />
      <div className="client-heading">
        <h1>{p.display_name}</h1>
        <Link
          className="button secondary icon-button"
          href={base + "/edit?focus=name"}
          aria-label={ui.editClientName}
          title={ui.editClientName}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
            focusable="false"
          >
            <path d="m16 3 5 5-12 12-6 1 1-6L16 3Z" />
            <path d="m13 6 5 5M4 15l5 5" />
          </svg>
        </Link>
      </div>
      <div className="actions">
        <Link className="button secondary" href={base + "/edit"}>
          {content.edit}
        </Link>
        {p.status === "active" && (
          <Link href={base + "/requests/new?type=consultation"}>
            {ui.discussClient}
          </Link>
        )}
      </div>
      <section className="card" aria-labelledby="client-preferences">
        <h2 id="client-preferences">{ui.clientPreferences}</h2>
        <p className="preserve">
          {activeDescription(p) || content.emptyPreferences}
        </p>
        {p.notes && <p className="preserve">{p.notes}</p>}
        <Link href={base + "/edit#preferences"}>{content.editPreferences}</Link>
      </section>
      {p.status === "active" && (
        <div>
          <Link className="button" href={base + "/requests/new"}>
            {content.startRequest}
          </Link>
        </div>
      )}
      <section id="requests">
        <h2>{ui.requests}</h2>
        {rs.length ? (
          rs.map((r) => (
            <article className="card" key={r.id}>
              <h3>
                <Link href={base + "/requests/" + r.id}>
                  {r.request_number}
                </Link>
              </h3>
              {r.travel_timing_type !== "unsure" && (
                <p>
                  {timingText(r.travel_timing_type, r.travel_timing_details)}
                </p>
              )}
              {r.traveller_count_category !== "unsure" && (
                <p>
                  {ui.travellers2}
                  {travellerText(r.traveller_count_category)}
                </p>
              )}
              <p className="badge">{requestStatuses[r.status]}</p>
              {r.changes_pending_review && <p>{content.pendingReview}</p>}
              <p>
                <Link href={base + "/requests/" + r.id}>
                  {ui.viewRequestDetails}
                </Link>
              </p>
            </article>
          ))
        ) : (
          <p>{ui.noRequestsYet}</p>
        )}
      </section>
    </div>
  );
}
