import { ui } from "@/config/ui";
import Link from "next/link";
import { getSalesData } from "@/features/sales/services/sales";
import { RetryNotification } from "@/features/sales/components/RetryNotification";
// This dynamic server component takes a fresh operational snapshot per request.
/* eslint-disable react-hooks/purity */
export default async function Sales() {
  const d = await getSalesData();
  const contacted = d.opportunities.filter((o) => o.first_contacted_at);
  const hours = contacted.length
    ? contacted.reduce(
        (s, o) =>
          s +
          (Date.parse(o.first_contacted_at!) - Date.parse(o.created_at)) /
            3600000,
        0,
      ) / contacted.length
    : 0;
  const metrics = [
    ["Registered agents", d.agents.length],
    [
      "New agents (7 days)",
      d.agents.filter(
        (a) => Date.parse(a.created_at) > Date.now() - 7 * 86400000,
      ).length,
    ],
    ["Saved clients", d.profiles.length],
    [
      "Updates awaiting review",
      d.requests.filter((r) => r.changes_pending_review).length,
    ],
    [
      "Clients per agent",
      (d.profiles.length / Math.max(1, d.agents.length)).toFixed(1),
    ],
    [
      "New opportunities",
      d.opportunities.filter((o) => o.status === "new").length,
    ],
    [
      "Open opportunities",
      d.opportunities.filter((o) => o.status !== "closed").length,
    ],
    ["Requests submitted", d.requests.length],
    [
      "Requests awaiting action",
      d.requests.filter((r) => r.status === "new").length,
    ],
    [
      "Requests in progress",
      d.requests.filter(
        (r) =>
          !["new", "confirmed", "closed_without_booking"].includes(r.status),
      ).length,
    ],
    [
      "Requests per client",
      (d.requests.length / Math.max(1, d.profiles.length)).toFixed(1),
    ],
    [
      "Requests per agent",
      (d.requests.length / Math.max(1, d.agents.length)).toFixed(1),
    ],
    [
      "Confirmed requests",
      d.requests.filter((r) => r.status === "confirmed").length,
    ],
    ["Opportunities contacted", contacted.length],
    ["Average first follow-up (hours)", hours.toFixed(1)],
  ];
  return (
    <div className="stack">
      <h1>{ui.salesOverview2}</h1>
      <div className="grid">
        {metrics.map(([title, value]) => (
          <div className="card" key={title}>
            <div className="metric">{value}</div>
            {title}
          </div>
        ))}
      </div>
      <section className="card">
        <h2>{ui.notificationsRequiringAttention}</h2>
        {d.notifications
          .filter((n) => n.delivery_status === "failed")
          .map((n) => (
            <p key={n.id}>
              {n.event_type} · {n.attempt_count}
              {ui.attempts}{" "}
              {n.requires_reconciliation ? (
                <span>Manual delivery reconciliation required.</span>
              ) : (
                <RetryNotification id={n.id} />
              )}
            </p>
          ))}
        {!d.notifications.some((n) => n.delivery_status === "failed") && (
          <p>{ui.noFailedNotificationsInTheLatest200}</p>
        )}
      </section>
      <section className="card">
        <h2>{ui.recentActivity}</h2>
        {d.activities.slice(0, 30).map((a) => (
          <p key={a.id}>
            {new Date(a.created_at).toLocaleString("en-GB")} ·{" "}
            {a.event_type.replaceAll("_", " ")}{" "}
            {a.request_id && (
              <Link href={"/sales/requests/" + a.request_id}>
                {ui.openRequest}
              </Link>
            )}
          </p>
        ))}
      </section>
    </div>
  );
}
