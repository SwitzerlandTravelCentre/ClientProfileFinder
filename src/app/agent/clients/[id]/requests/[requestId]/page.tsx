import { ui } from "@/config/ui";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  getClientProfile,
  getClientRequests,
  getActivities,
} from "@/features/client-profiles/services/profiles";
import { requireAgent } from "@/lib/auth/session";
import type { RequestUpdate } from "@/domain/models";
import { requestStatuses } from "@/domain/statuses";
import { content } from "@/config/content";
import {
  timingText,
  travellerText,
  contactText,
} from "@/features/requests/services/presentation";
import { RequestActions } from "@/features/requests/components/RequestActions";
import { RequestHistory } from "@/features/requests/components/RequestHistory";
export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; requestId: string }>;
  searchParams: Promise<{ sent?: string }>;
}) {
  const { id, requestId } = await params;
  const p = await getClientProfile(id);
  const r = (await getClientRequests(id)).find((r) => r.id === requestId);
  if (!r) notFound();
  const sent = (await searchParams).sent === "1";
  const clientUrl = "/agent/clients/" + id;
  const requestUrl = clientUrl + "/requests/" + r.id;
  const description =
    r.submitted_description_snapshot || content.emptyPreferences;
  if (sent) {
    const original = r.original_submission;
    return (
      <article className="stack">
        <div role="status">
          <h1>{content.requestSent}</h1>
          <p>{content.requestReceived}</p>
        </div>
        <p className="muted">
          {ui.yourRequestNumber}
          {r.request_number}
        </p>
        <p>
          <strong>
            {ui.client}
            <Link href={clientUrl}>{p.display_name}</Link>
          </strong>
        </p>
        <section className="card">
          {original.message && (
            <>
              <h2>{ui.yourMessage}</h2>
              <p className="preserve">{original.message}</p>
            </>
          )}
          <p>
            {ui.contact}
            {contactText(original.contact)} {original.phone}
          </p>
        </section>
        <details>
          <summary>{ui.submittedPreferences}</summary>
          <p className="preserve">{description}</p>
        </details>
        <div className="actions confirmation-actions">
          <Link className="button" href="/agent/clients">
            {content.back}
          </Link>
          <Link href={requestUrl}>{ui.viewRequestDetails}</Link>
        </div>
      </article>
    );
  }
  const db = await requireAgent();
  const { data, error } = await db
    .from("request_updates")
    .select("*")
    .eq("request_id", r.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load updates.");
  const activity = (await getActivities(id)).filter(
    (a) =>
      a.request_id === r.id &&
      (a.new_status || a.event_type === "changes_reviewed"),
  );
  return (
    <article className="stack">
      <nav className="actions muted" aria-label="Breadcrumb">
        <Link href="/agent/clients" aria-label={content.back}>
          <span aria-hidden="true">← </span>My Clients
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={clientUrl} aria-label={ui.backToClient}>
          {p.display_name}
        </Link>
      </nav>
      <div className="page-heading actions">
        <div>
          <h1>{p.display_name}</h1>
          <div className="actions">
            <small className="muted">
              {ui.requestNumber}
              <code>{r.request_number}</code>
            </small>
            <span className="badge request-status">
              {requestStatuses[r.status]}
            </span>
          </div>
        </div>
        <RequestActions request={r} />
      </div>
      {r.changes_pending_review && <p role="status">{content.pendingReview}</p>}
      <section className="stack" aria-labelledby="travel-request-heading">
        <div>
          <h2 id="travel-request-heading">Travel Request</h2>
          <small className="muted">
            Sent to us on{" "}
            <time dateTime={r.created_at}>
              {new Date(r.created_at).toLocaleString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/Zurich",
              })}
            </time>
          </small>
        </div>
        <div className="table-wrap card">
          <table
            className="table-fixed"
            aria-labelledby="travel-request-heading"
          >
            <colgroup>
              <col className="w-1/3" />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <th scope="row" className="muted">
                  Travel period
                </th>
                <td>
                  {timingText(r.travel_timing_type, r.travel_timing_details)}
                </td>
              </tr>
              <tr>
                <th scope="row" className="muted">
                  Travellers
                </th>
                <td>{travellerText(r.traveller_count_category)}</td>
              </tr>
              <tr>
                <th scope="row" className="muted">
                  Preferred contact
                </th>
                <td>
                  {contactText(r.contact_method)} {r.contact_phone}
                </td>
              </tr>
              {r.message && (
                <tr>
                  <th scope="row" className="muted">
                    {ui.yourMessage}
                  </th>
                  <td className="preserve">{r.message}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <RequestHistory
        framed
        updates={data as RequestUpdate[]}
        reviewedAt={r.last_reviewed_at}
      />
      {activity.length > 0 && (
        <section>
          <h2>{ui.progress}</h2>
          {activity.map((a) => (
            <p key={a.id}>
              {new Date(a.created_at).toLocaleString("en-GB")} ·{" "}
              {a.new_status
                ? requestStatuses[a.new_status as keyof typeof requestStatuses]
                : ui.changesReviewed}
            </p>
          ))}
        </section>
      )}
    </article>
  );
}
