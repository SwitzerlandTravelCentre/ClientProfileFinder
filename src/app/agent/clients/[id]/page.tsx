import Link from "next/link";
import {
  getClientProfile,
  getClientRequests,
} from "@/features/client-profiles/services/profiles";
import { activeDescription } from "@/domain/models";
import { requestStatuses } from "@/domain/statuses";
import { PreferenceSummary } from "@/components/ui/PreferenceSummary";
export default async function ProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const p = await getClientProfile(id);
  const rs = await getClientRequests(id);
  return (
    <div className="stack">
      <Link href="/agent/clients">My Client Profiles</Link>
      <h1>Client Profile — {p.display_name}</h1>
      <p className="muted">
        Created {new Date(p.created_at).toLocaleDateString("en-GB")} · Updated{" "}
        {new Date(p.updated_at).toLocaleDateString("en-GB")} · {p.status}
      </p>
      <div className="actions">
        <Link className="button secondary" href={id + "/edit"}>
          Edit / Rename / Archive
        </Link>
        {p.status === "active" && (
          <>
            <Link className="button" href={id + "/requests/new"}>
              New Request
            </Link>
            <Link href={id + "/requests/new?type=consultation"}>
              Discuss This Client Profile
            </Link>
          </>
        )}
      </div>
      <section className="card">
        <h2>Travel Preferences</h2>
        <PreferenceSummary answers={p.slider_answers} />
        <p className="preserve">{activeDescription(p)}</p>
        {p.notes && <p className="preserve">{p.notes}</p>}
      </section>
      <section>
        <h2>Requests</h2>
        {rs.length ? (
          rs.map((r) => (
            <p key={r.id}>
              <Link href={id + "/requests/" + r.id}>{r.title}</Link> ·{" "}
              {requestStatuses[r.status]}
            </p>
          ))
        ) : (
          <p>No requests yet.</p>
        )}
      </section>
      <aside className="notice">
        Our Switzerland team has received this profile. We can discuss the
        possibilities with you personally.
      </aside>
    </div>
  );
}
