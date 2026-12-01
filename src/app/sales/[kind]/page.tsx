import Link from "next/link";
import { notFound } from "next/navigation";
import { getSalesData } from "@/features/sales/services/sales";
import { StaffForm } from "@/features/sales/components/StaffForm";
import { database } from "@/lib/database/server";
export default async function List({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { kind } = await params;
  if (!["agents", "opportunities", "requests", "staff"].includes(kind))
    notFound();
  const d = await getSalesData();
  const q = await searchParams;
  if (kind === "staff") {
    const db = await database();
    const {
      data: { user },
    } = await db.auth.getUser();
    const admin = d.staff.some(
      (s) => s.auth_user_id === user?.id && s.role === "admin" && s.active,
    );
    return (
      <div className="stack">
        <h1>Staff Access</h1>
        {d.staff.map((s) => (
          <p key={s.id}>
            {s.auth_user_id} · {s.role} · {s.active ? "active" : "inactive"}
          </p>
        ))}
        {admin && <StaffForm />}
      </div>
    );
  }
  const rows =
    kind === "agents"
      ? d.agents.map((a) => ({
          id: a.id,
          title: a.name || a.email,
          agent: a,
          agency: a.agency_name,
          status: "",
          created: a.created_at,
          updated: a.updated_at,
          extra:
            d.profiles.filter((p) => p.agent_id === a.id).length +
            " profiles · " +
            d.requests.filter((r) =>
              d.profiles.some(
                (p) => p.id === r.client_profile_id && p.agent_id === a.id,
              ),
            ).length +
            " requests",
          owner: "",
        }))
      : (kind === "opportunities" ? d.opportunities : d.requests).map((r) => {
          const p = d.profiles.find((p) => p.id === r.client_profile_id)!;
          const a = d.agents.find((a) => a.id === p.agent_id)!;
          return {
            id: r.id,
            title: p.display_name,
            agent: a,
            agency: a.agency_name,
            status: r.status,
            created: r.created_at,
            updated: r.updated_at,
            extra:
              "request_type" in r
                ? r.request_type + " · " + r.travel_timing_type
                : d.requests.filter((x) => x.client_profile_id === p.id)
                    .length + " requests",
            owner: r.assigned_staff_id ?? "Unassigned",
          };
        });
  const filtered = rows.filter(
    (r) =>
      (!q.status || r.status === q.status) &&
      [r.title, r.agent.email, r.agency]
        .join(" ")
        .toLowerCase()
        .includes((q.q ?? "").toLowerCase()),
  );
  return (
    <div className="stack">
      <h1>
        {kind === "agents"
          ? "Travel Agents"
          : kind === "requests"
            ? "Requests"
            : "Client Profile Opportunities"}
      </h1>
      <form className="actions">
        <label>
          Search
          <input name="q" defaultValue={q.q} />
        </label>
        {kind !== "agents" && (
          <label>
            Status
            <select name="status" defaultValue={q.status ?? ""}>
              <option value="">All statuses</option>
              {Array.from(new Set(rows.map((r) => r.status))).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <button className="secondary">Search</button>
      </form>
      <div className="table-wrap card">
        <table>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Agent / Agency</th>
              <th>Status / Details</th>
              <th>Assigned</th>
              <th>Created / Last activity</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={"/sales/" + kind + "/" + r.id}>{r.title}</Link>
                </td>
                <td>
                  {r.agent.email}
                  <br />
                  {r.agency}
                </td>
                <td>
                  {r.status}
                  <br />
                  {r.extra}
                </td>
                <td>{r.owner}</td>
                <td>
                  {new Date(r.created).toLocaleDateString("en-GB")}
                  <br />
                  {new Date(r.updated).toLocaleDateString("en-GB")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <p>No matching records.</p>}
      </div>
    </div>
  );
}
