import { ui } from "@/config/ui";
import {
  timingText,
  travellerText,
} from "@/features/requests/services/presentation";
import { requestStatuses } from "@/domain/statuses";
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
        <h1>{ui.staffAccess2}</h1>
        {d.staff.map((s) => (
          <p key={s.id}>
            {s.email || s.auth_user_id} · {s.role} ·{" "}
            {s.active ? "active" : "inactive"}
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
            " clients · " +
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
            title:
              "request_number" in r
                ? r.request_number + " · " + p.display_name
                : p.display_name,
            agent: a,
            agency: a.agency_name,
            status: r.status,
            created: r.created_at,
            updated: r.updated_at,
            extra:
              "request_type" in r
                ? [
                    timingText(r.travel_timing_type, r.travel_timing_details),
                    travellerText(r.traveller_count_category) + " travellers",
                    r.changes_pending_review ? "Updated — awaiting review" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : d.requests.filter((x) => x.client_profile_id === p.id)
                    .length + " requests",
            owner: r.assigned_staff_id
              ? d.staff.find((s) => s.id === r.assigned_staff_id)?.email ||
                "Assigned"
              : "Unassigned",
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
            : "Saved Clients"}
      </h1>
      <form className="actions sales-filters">
        <label>
          {ui.search}
          <input name="q" defaultValue={q.q} />
        </label>
        {kind !== "agents" && (
          <label>
            {ui.status}
            <select name="status" defaultValue={q.status ?? ""}>
              <option value="">{ui.allStatuses}</option>
              {Array.from(new Set(rows.map((r) => r.status))).map((s) => (
                <option key={s} value={s}>
                  {requestStatuses[s as keyof typeof requestStatuses] ??
                    s.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="secondary">{ui.search}</button>
      </form>
      <div className="data-table table-wrap card">
        <table>
          <thead>
            <tr>
              <th>{ui.reference}</th>
              <th>{ui.agentAgency}</th>
              <th>{ui.statusDetails}</th>
              <th>{ui.assigned}</th>
              <th>{ui.createdLastActivity}</th>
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
                  {requestStatuses[r.status as keyof typeof requestStatuses] ??
                    r.status.replaceAll("_", " ")}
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
        {!filtered.length && <p>{ui.noMatchingRecords}</p>}
      </div>
    </div>
  );
}
