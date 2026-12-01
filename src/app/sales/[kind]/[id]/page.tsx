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
      <h1>{kind === "agents" ? "Travel Agent" : p!.display_name}</h1>
      <section className="card">
        <h2>Commercial contact: travel agent</h2>
        <p>
          <Link href={"/sales/agents/" + a.id}>{a.name || a.email}</Link> ·{" "}
          {a.agency_name || "Agency not supplied"}
        </p>
        <p>
          <a href={"mailto:" + a.email}>{a.email}</a> (email verified)
        </p>
        <p>
          {a.phone} · {a.preferred_contact_method}
        </p>
        <p>Registered {new Date(a.created_at).toLocaleDateString("en-GB")}</p>
      </section>
      {p && (
        <section className="card">
          <h2>Client profile: {p.display_name}</h2>
          <PreferenceSummary answers={p.slider_answers} />
          <p className="preserve">{activeDescription(p)}</p>
          <p className="preserve">{p.notes}</p>
          {o && (
            <p>
              Contact invitation:{" "}
              {new Date(o.contact_invitation_at).toLocaleString("en-GB")}
            </p>
          )}
        </section>
      )}
      {kind === "requests" && r && (
        <section className="card stack">
          <h2>Submitted request snapshot</h2>
          <p>
            {r.title} · {r.request_type} · {r.input_method}
          </p>
          <p className="preserve">{r.message}</p>
          <PreferenceSummary answers={r.submitted_profile_snapshot} />
          <p className="preserve">{r.submitted_description_snapshot}</p>
          <p>
            {r.travel_timing_type}{" "}
            {Object.values(r.travel_timing_details).join(" – ")} ·{" "}
            {r.traveller_count_category} travellers
          </p>
          <p>
            Contact agent: {r.contact_method} {r.contact_phone}
          </p>
        </section>
      )}
      {record && kind !== "agents" && (
        <SalesAction
          key={record.updated_at}
          id={id}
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
        <h2>Related client opportunities and requests</h2>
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
                      Opportunity: {o.status}
                    </Link>
                  </p>
                ))}
              {d.requests
                .filter((r) => r.client_profile_id === x.id)
                .map((r) => (
                  <p key={r.id}>
                    <Link href={"/sales/requests/" + r.id}>
                      {r.title} · {r.status}
                    </Link>
                  </p>
                ))}
            </div>
          ))}
      </section>
      <section className="card">
        <h2>Activity and internal contact history</h2>
        {d.activities
          .filter(
            (x) =>
              x.agent_id === a.id &&
              (kind === "agents" || x.client_profile_id === p?.id),
          )
          .map((x) => (
            <p key={x.id}>
              {new Date(x.created_at).toLocaleString("en-GB")} · {x.event_type}{" "}
              · {x.visibility}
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
