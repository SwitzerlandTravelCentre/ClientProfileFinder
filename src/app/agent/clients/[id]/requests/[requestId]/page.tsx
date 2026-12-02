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
    <article className="narrow stack">
      {!sent && <Link href="/agent/clients">{content.back}</Link>}
      {sent && (
        <div role="status">
          <h1>{content.requestSent}</h1>
          <p>{content.requestReceived}</p>
        </div>
      )}
      {sent ? <h2>{r.request_number}</h2> : <h1>{r.request_number}</h1>}
      <p>
        <Link href={"/agent/clients/" + id}>{p.display_name}</Link> ·{" "}
        {timingText(r.travel_timing_type, r.travel_timing_details)}
      </p>
      <p className="badge">{requestStatuses[r.status]}</p>
      {r.changes_pending_review && <p role="status">{content.pendingReview}</p>}
      <section className="card">
        <p>
          {ui.travellers2}
          {travellerText(r.traveller_count_category)}
        </p>
        {r.message && <p className="preserve">{r.message}</p>}
        <p>
          {ui.contact}
          {contactText(r.contact_method)} {r.contact_phone}
        </p>
        <small>
          {ui.sent}
          {new Date(r.created_at).toLocaleString("en-GB")}
        </small>
      </section>
      {sent ? (
        <Link className="button" href="/agent/clients">
          {content.back}
        </Link>
      ) : (
        <RequestActions request={r} />
      )}
      {sent && (
        <Link href={"/agent/clients/" + id + "/requests/" + r.id}>
          {ui.viewRequestDetails}
        </Link>
      )}
      <details>
        <summary>{ui.submittedPreferences}</summary>
        <p className="preserve">
          {r.submitted_description_snapshot || content.emptyPreferences}
        </p>
      </details>
      <RequestHistory updates={data as RequestUpdate[]} />
      {activity.length > 0 && (
        <section>
          <h2>{ui.progress}</h2>
          {activity.map((a) => (
            <p key={a.id}>
              {new Date(a.created_at).toLocaleString("en-GB")} ·{" "}
              {a.new_status
                ? requestStatuses[a.new_status as keyof typeof requestStatuses]
                : "Changes reviewed"}
            </p>
          ))}
        </section>
      )}
    </article>
  );
}
