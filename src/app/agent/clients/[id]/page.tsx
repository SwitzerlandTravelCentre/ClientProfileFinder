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
      <h1>{p.display_name}</h1>
      <div className="actions">
        {p.status === "active" && (
          <Link className="button" href={base + "/requests/new"}>
            {content.send}
          </Link>
        )}
        <Link className="button secondary" href={base + "/edit"}>
          {content.edit}
        </Link>
        {p.status === "active" && (
          <Link href={base + "/requests/new?type=consultation"}>
            {ui.discussClient}
          </Link>
        )}
      </div>
      <section className="card">
        <h2>{ui.clientPreferences}</h2>
        <p className="preserve">
          {activeDescription(p) || content.emptyPreferences}
        </p>
        {p.notes && <p className="preserve">{p.notes}</p>}
        <Link href={base + "/edit#preferences"}>{content.editPreferences}</Link>
      </section>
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
              <p>
                {timingText(r.travel_timing_type, r.travel_timing_details)} ·{" "}
                {travellerText(r.traveller_count_category)}
                {ui.travellers}
              </p>
              <p className="badge">{requestStatuses[r.status]}</p>
              {r.changes_pending_review && <p>{content.pendingReview}</p>}
            </article>
          ))
        ) : (
          <p>{ui.noRequestsYet}</p>
        )}
      </section>
    </div>
  );
}
