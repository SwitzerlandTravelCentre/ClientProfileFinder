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
        <label className="client-search">
          <span className="sr-only">{ui.search}</span>
          <input
            placeholder={content.searchClients}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          {ui.status}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">{ui.active}</option>
            <option value="archived">{ui.archived}</option>
          </select>
        </label>
        <p className="muted">
          {filtered.length} {filtered.length === 1 ? "client" : "clients"}
        </p>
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
            <article className="card client-card" key={p.id}>
              <div className="actions client-card-heading">
                <h2>
                  <Link href={base}>{p.display_name}</Link>
                </h2>
                <span className={r ? "badge" : "badge neutral"}>
                  {r ? requestStatuses[r.status] : ui.noRequestYet}
                </span>
              </div>
              {r ? (
                <>
                  <dl>
                    <dt>{ui.reference}</dt>
                    <dd>
                      <code>{r.request_number}</code>
                    </dd>
                    {r.travel_timing_type !== "unsure" && (
                      <>
                        <dt>Travel</dt>
                        <dd>
                          {timingText(
                            r.travel_timing_type,
                            r.travel_timing_details,
                          )}
                        </dd>
                      </>
                    )}
                    {r.traveller_count_category !== "unsure" && (
                      <>
                        <dt>Travellers</dt>
                        <dd>
                          {travellerText(r.traveller_count_category)}
                          {ui.travellers}
                        </dd>
                      </>
                    )}
                  </dl>
                  {r.changes_pending_review && <p>{content.pendingReview}</p>}
                </>
              ) : p.status === "active" ? (
                <p className="muted">{content.savedPreferences}</p>
              ) : null}
              <div className="actions card-actions">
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
        {!q && status === "active" && (
          <Link className="add-card" href="/agent/clients/new">
            <span aria-hidden="true">+</span>
            {content.addClientTile}
          </Link>
        )}
      </div>
      {!filtered.length && <p>{ui.noClientsFound}</p>}
    </>
  );
}
