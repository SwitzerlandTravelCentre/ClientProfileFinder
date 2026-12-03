import { ui } from "@/config/ui";
import { ReviewChanges } from "@/features/sales/components/ReviewChanges";
import { RequestHistory } from "@/features/requests/components/RequestHistory";
import {
  timingText,
  travellerText,
  contactText,
} from "@/features/requests/services/presentation";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSalesData } from "@/features/sales/services/sales";
import { SalesAction } from "@/features/sales/components/SalesAction";
import { activeDescription } from "@/domain/models";
import { requestStatuses, opportunityStatuses } from "@/domain/statuses";
import { PreferenceSummary } from "@/components/ui/PreferenceSummary";
export default async function Detail({
  params,
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id } = await params;
  const d = await getSalesData();
  if (!["agents", "opportunities", "requests"].includes(kind)) notFound();
  const o = d.opportunities.find((x) => x.id === id);
  const r = d.requests.find((x) => x.id === id);
  const p = d.profiles.find(
    (x) =>
      x.id ===
      (kind === "opportunities" ? o?.client_profile_id : r?.client_profile_id),
  );
  const a = d.agents.find(
    (x) => x.id === (kind === "agents" ? id : p?.agent_id),
  );
  if (!a || (kind !== "agents" && !p)) notFound();
  const record = kind === "opportunities" ? o : r;
  if (kind !== "agents" && !record) notFound();
  return (
    <article className="stack">
      <Link href={"/sales/" + kind}>
        {ui.backTo}{" "}
        {kind === "opportunities"
          ? "Clients"
          : kind === "requests"
            ? "Requests"
            : "Agents"}
      </Link>
      <h1>
        {kind === "agents"
          ? "Travel Agent"
          : kind === "requests"
            ? r!.request_number
            : p!.display_name}
      </h1>
      <section className="card">
        <h2>{ui.travelAgent}</h2>
        <p>
          <Link href={"/sales/agents/" + a.id}>{a.name || a.email}</Link> ·{" "}
          {a.agency_name || "Agency not supplied"}
        </p>
        <p>
          <a href={"mailto:" + a.email}>{a.email}</a>
          {ui.emailVerified}
        </p>
        <p>
          {a.phone} · {a.preferred_contact_method}
        </p>
        <p>
          {ui.registered}
          {new Date(a.created_at).toLocaleDateString("en-GB")}
        </p>
      </section>
      {p && (
        <section className="card">
          <h2>
            {ui.client}
            {p.display_name}
          </h2>
          <PreferenceSummary answers={p.slider_answers} />
          <p className="preserve">{activeDescription(p)}</p>
          <p className="preserve">{p.notes}</p>
          {o && (
            <p>
              {ui.saved}
              {new Date(o.contact_invitation_at).toLocaleString("en-GB")}
            </p>
          )}
        </section>
      )}
      {kind === "requests" && r && (
        <>
          <section className="card stack">
            <h2>{ui.request}</h2>
            <p className="badge">{requestStatuses[r.status]}</p>
            <p>
              {timingText(r.travel_timing_type, r.travel_timing_details)} ·{" "}
              {travellerText(r.traveller_count_category)}
              {ui.travellers}
            </p>
            <p className="preserve">{r.message}</p>
            <p>
              {ui.contact}
              {contactText(r.contact_method)} {r.contact_phone}
            </p>
            {r.changes_pending_review && (
              <ReviewChanges id={r.id} version={r.agent_update_version} />
            )}
            {r.last_reviewed_at && (
              <p>
                {ui.lastReviewed}{" "}
                {new Date(r.last_reviewed_at).toLocaleString("en-GB")} ·{" "}
                {d.staff.find((s) => s.id === r.last_reviewed_by)?.email ||
                  "STC Signature"}
              </p>
            )}
          </section>
          <details className="card">
            <summary>{ui.originalSubmission}</summary>
            <p>
              {timingText(
                r.original_submission.timing,
                r.original_submission.details,
              )}{" "}
              · {travellerText(r.original_submission.count)}
              {ui.travellers}
            </p>
            <p className="preserve">{r.original_submission.message}</p>
            <p>
              {[
                r.original_submission.clientName,
                r.original_submission.agentName,
                r.original_submission.agency,
                r.original_submission.email,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p>
              {ui.contact}
              {contactText(r.original_submission.contact)}{" "}
              {r.original_submission.phone}
            </p>
            {!r.original_submission.contactDetailsKnown && (
              <p>{ui.contactDetailsWereNotRecordedWithThis}</p>
            )}
            <PreferenceSummary answers={r.submitted_profile_snapshot} />
            <p className="preserve">{r.submitted_description_snapshot}</p>
          </details>
          <RequestHistory
            reviewedAt={r.last_reviewed_at}
            updates={d.request_updates
              .filter((u) => u.request_id === r.id)
              .sort(
                (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
              )}
          />
        </>
      )}
      {record && kind !== "agents" && (
        <SalesAction
          key={`${id}:${record.sales_revision}`}
          id={id}
          revision={record.sales_revision}
          kind={kind === "opportunities" ? "opportunity" : "request"}
          status={record.status}
          owner={record.assigned_staff_id}
          staff={d.staff}
          statuses={
            kind === "opportunities"
              ? [...opportunityStatuses]
              : Object.keys(requestStatuses)
          }
        />
      )}
      <section className="card">
        <h2>{ui.clientsAndRequests}</h2>
        {d.profiles
          .filter(
            (x) => x.agent_id === a.id && (kind === "agents" || x.id === p?.id),
          )
          .map((x) => (
            <div key={x.id}>
              <h3>{x.display_name}</h3>
              {d.opportunities
                .filter((o) => o.client_profile_id === x.id)
                .map((o) => (
                  <p key={o.id}>
                    <Link href={"/sales/opportunities/" + o.id}>
                      {ui.opportunity}
                      {o.status}
                    </Link>
                  </p>
                ))}
              {d.requests
                .filter((r) => r.client_profile_id === x.id)
                .map((r) => (
                  <p key={r.id}>
                    <Link href={"/sales/requests/" + r.id}>
                      {r.request_number} · {requestStatuses[r.status]}
                    </Link>
                  </p>
                ))}
            </div>
          ))}
      </section>
      <section className="card">
        <h2>{ui.salesNotesAndActivity}</h2>
        {d.activities
          .filter(
            (x) =>
              x.agent_id === a.id &&
              (kind === "agents" || x.client_profile_id === p?.id),
          )
          .map((x) => (
            <p key={x.id}>
              {new Date(x.created_at).toLocaleString("en-GB")} ·{" "}
              {x.event_type.replaceAll("_", " ")} ·{" "}
              {x.visibility === "internal" ? "Internal" : "Shared"}
              <br />
              {x.previous_status && x.previous_status + " → "}
              {x.new_status}
              <span className="preserve">{x.note}</span>
            </p>
          ))}
      </section>
    </article>
  );
}
