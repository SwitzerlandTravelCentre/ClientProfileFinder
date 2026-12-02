"use client";
import { ui } from "@/config/ui";
import { useState } from "react";
import Link from "next/link";
import type { Profile, ClientRequest, Activity } from "@/domain/models";
import { requestStatuses } from "@/domain/statuses";
import { content } from "@/config/content";
import {
  timingText,
  travellerText,
} from "@/features/requests/services/presentation";
export function ClientList({
  profiles,
  requests,
  activity,
}: {
  profiles: Profile[];
  requests: ClientRequest[];
  activity: Pick<Activity, "client_profile_id" | "created_at">[];
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("active");
  const lastActivity = (p: Profile) =>
    Math.max(
      Date.parse(p.created_at),
      ...activity
        .filter((a) => a.client_profile_id === p.id)
        .map((a) => Date.parse(a.created_at)),
      ...requests
        .filter((r) => r.client_profile_id === p.id)
        .map((r) => Date.parse(r.last_agent_update_at || r.created_at)),
    );
  const filtered = profiles
    .filter(
      (p) =>
        p.status === status &&
        (
          p.display_name +
          " " +
          requests
            .filter((r) => r.client_profile_id === p.id)
            .map((r) => r.request_number)
            .join(" ")
        )
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) => lastActivity(b) - lastActivity(a));
  return (
    <>
      <div className="actions filters">
        <label>
          {ui.search}
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label>
          {ui.status}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">{ui.active}</option>
            <option value="archived">{ui.archived}</option>
          </select>
        </label>
      </div>
      <div className="grid card-grid">
        {filtered.map((p) => {
          const rs = requests
            .filter((r) => r.client_profile_id === p.id)
            .sort(
              (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
            );
          const r = rs[0];
          const base = "/agent/clients/" + p.id;
          return (
            <article className="card stack" key={p.id}>
              <h2>
                <Link href={base}>{p.display_name}</Link>
              </h2>
              {r ? (
                <>
                  <p>
                    {r.request_number}
                    {r.travel_timing_type !== "unsure" && (
                      <>
                        {" "}
                        ·{" "}
                        {timingText(
                          r.travel_timing_type,
                          r.travel_timing_details,
                        )}
                      </>
                    )}
                  </p>
                  {r.traveller_count_category !== "unsure" && (
                    <p>
                      {travellerText(r.traveller_count_category)}
                      {ui.travellers}
                    </p>
                  )}
                  <p className="badge">{requestStatuses[r.status]}</p>
                  {r.changes_pending_review && <p>{content.pendingReview}</p>}
                </>
              ) : (
                <p>{ui.noRequestYet}</p>
              )}
              <div className="actions">
                {r ? (
                  <Link href={base + "/requests/" + r.id}>
                    {ui.viewRequestDetails}
                  </Link>
                ) : (
                  p.status === "active" && (
                    <Link href={base + "/requests/new"}>
                      {content.startRequest}
                    </Link>
                  )
                )}
                {rs.length > 1 && (
                  <Link href={base + "#requests"}>{ui.viewAllRequests}</Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!filtered.length && <p>{ui.noClientsFound}</p>}
    </>
  );
}
