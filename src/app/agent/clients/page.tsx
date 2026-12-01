import Link from "next/link";
import { getAgentWorkspace } from "@/features/client-profiles/services/profiles";
import { content } from "@/config/content";
import { requestStatuses } from "@/domain/statuses";
export default async function Clients({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { profiles, requests } = await getAgentWorkspace();
  const p = await searchParams;
  const filtered = profiles.filter(
    (x) =>
      x.status === (p.status === "archived" ? "archived" : "active") &&
      x.display_name.toLowerCase().includes((p.q ?? "").toLowerCase()),
  );
  return (
    <div className="stack">
      <div className="actions">
        <h1>{content.workspace}</h1>
        <Link href="/agent/clients/new" className="button">
          Create New Client Profile
        </Link>
      </div>
      <p>
        Select a client to review preferences, create a request or continue a
        discussion.
      </p>
      <form className="actions">
        <label>
          Search profiles
          <input name="q" defaultValue={p.q} />
        </label>
        <label>
          Show
          <select name="status" defaultValue={p.status ?? "active"}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <button className="secondary">Apply filters</button>
      </form>
      <div className="grid">
        {filtered.map((x) => {
          const rs = requests.filter((r) => r.client_profile_id === x.id);
          return (
            <article className="card stack" key={x.id}>
              <h2>
                <Link href={"/agent/clients/" + x.id}>{x.display_name}</Link>
              </h2>
              <p>
                {
                  Object.values(x.slider_answers).filter((a) => a.answered)
                    .length
                }{" "}
                preferences saved · {rs.length} requests
              </p>
              {rs[0] && (
                <p className="badge">{requestStatuses[rs[0].status]}</p>
              )}
              <div className="actions">
                <Link href={"/agent/clients/" + x.id}>Open profile</Link>
                {x.status === "active" && (
                  <Link href={"/agent/clients/" + x.id + "/requests/new"}>
                    Create Request
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!filtered.length && (
        <p className="card">
          No profiles here yet. Create a new client profile to begin.
        </p>
      )}
    </div>
  );
}
