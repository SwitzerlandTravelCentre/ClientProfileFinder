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
  isRequestUpdateReviewed,
  requestDateText,
} from "@/features/requests/services/presentation";
import { RequestActions } from "@/features/requests/components/RequestActions";
import { RequestHistory } from "@/features/requests/components/RequestHistory";
function RequestValue({
  current,
  previous,
}: {
  current: string;
  previous?: string;
}) {
  if (previous === undefined || previous === current) return current;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <strong>{current}</strong>
      <small className="muted">
        <span className="sr-only">Previously </span>
        <del>{previous}</del> · Changed · awaiting review
      </small>
    </div>
  );
}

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
      <article className="stack request-confirmation">
        <header className="page-heading">
          <h1>{content.requestSent}</h1>
          <p role="status">{content.requestReceived}</p>
        </header>
        <div className="card stack">
          <div>
            <p>
              {ui.yourRequestNumber}
              <strong>{r.request_number}</strong>
            </p>
            <p>
              {ui.client}
              <Link href={clientUrl}>
                {original.clientName ?? p.display_name}
              </Link>
            </p>
            <p>
              {ui.contact}
              {contactText(original.contact)}
              {original.phone && ` ${original.phone}`}
            </p>
          </div>
          {original.message && (
            <section>
              <h2>{ui.clientWishes}</h2>
              <p className="preserve">{original.message}</p>
            </section>
          )}
          <details>
            <summary>{ui.travelPreferences}</summary>
            <p className="preserve">{description}</p>
          </details>
        </div>
        <div className="actions">
          <Link className="button" href={requestUrl}>
            {ui.viewRequestDetails}
          </Link>
          <Link className="button secondary" href="/agent/clients">
            {content.back}
          </Link>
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
  const updates = data as RequestUpdate[];
  const pending = r.changes_pending_review
    ? updates.filter(
        (update) => !isRequestUpdateReviewed(update, r.last_reviewed_at),
      )
    : [];
  const priorTiming = pending.findLast((update) => update.changes.timing)
    ?.changes.timing?.before;
  const priorTravellers = pending.findLast(
    (update) => update.changes.travellers,
  )?.changes.travellers?.before;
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
      <RequestActions request={r}>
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
      </RequestActions>
      <section className="stack" aria-labelledby="travel-request-heading">
        <div className="actions justify-between">
          <div>
            <h2 id="travel-request-heading">Travel Request</h2>
            <small className="muted">
              Sent to us on{" "}
              <time dateTime={r.created_at}>
                {requestDateText(r.created_at)}
              </time>
            </small>
          </div>
          {r.changes_pending_review && (
            <span className="badge request-status" role="status">
              {pending.length
                ? `${pending.length} ${pending.length === 1 ? "update" : "updates"} awaiting our review`
                : content.pendingReview}
            </span>
          )}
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
            <tbody className="bg-(--color-surface)">
              <tr>
                <th scope="row" className="muted">
                  Travel period
                </th>
                <td>
                  <RequestValue
                    current={timingText(
                      r.travel_timing_type,
                      r.travel_timing_details,
                    )}
                    previous={
                      priorTiming &&
                      timingText(priorTiming.type, priorTiming.details)
                    }
                  />
                </td>
              </tr>
              <tr>
                <th scope="row" className="muted">
                  Travellers
                </th>
                <td>
                  <RequestValue
                    current={travellerText(r.traveller_count_category)}
                    previous={priorTravellers && travellerText(priorTravellers)}
                  />
                </td>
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
        updates={updates}
        submittedAt={r.created_at}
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
