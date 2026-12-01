import { notFound } from "next/navigation";
import Link from "next/link";
import {
  getClientProfile,
  getClientRequests,
  getActivities,
} from "@/features/client-profiles/services/profiles";
import { requestStatuses, statusExplanations } from "@/domain/statuses";
import { PreferenceSummary } from "@/components/ui/PreferenceSummary";
export default async function RequestPage({
  params,
}: {
  params: Promise<{ id: string; requestId: string }>;
}) {
  const { id, requestId } = await params;
  const p = await getClientProfile(id);
  const r = (await getClientRequests(id)).find((r) => r.id === requestId);
  if (!r) notFound();
  const activity = (await getActivities(id)).filter(
    (a) => a.request_id === requestId,
  );
  return (
    <article className="stack">
      <Link href={"/agent/clients/" + id}>{p.display_name}</Link>
      <h1>{r.title}</h1>
      <p className="badge">{requestStatuses[r.status]}</p>
      <p>{statusExplanations[r.status]}</p>
      <section className="card stack">
        <p>
          Submitted {new Date(r.created_at).toLocaleString("en-GB")} ·{" "}
          {r.request_type}
        </p>
        <p className="preserve">{r.message}</p>
        <PreferenceSummary answers={r.submitted_profile_snapshot} />
        <p className="preserve">{r.submitted_description_snapshot}</p>
        <p>
          Travel timing: {r.travel_timing_type}{" "}
          {Object.values(r.travel_timing_details).join(" – ")}
        </p>
        <p>Travellers: {r.traveller_count_category}</p>
        <p>
          Contact the agent: {r.contact_method} {r.contact_phone}
        </p>
      </section>
      <section>
        <h2>Request updates</h2>
        {activity.map((a) => (
          <p key={a.id}>
            {new Date(a.created_at).toLocaleString("en-GB")} ·{" "}
            {a.new_status
              ? requestStatuses[a.new_status as keyof typeof requestStatuses]
              : a.event_type.replaceAll("_", " ")}
          </p>
        ))}
      </section>
      <p className="muted">
        Submitted details are retained as a snapshot. To discuss a different
        journey, create a new request.
      </p>
      <Link className="button" href={"/agent/clients/" + id + "/requests/new"}>
        Create Another Request
      </Link>
    </article>
  );
}
