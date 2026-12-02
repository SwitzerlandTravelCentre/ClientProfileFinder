import "server-only";
import { updateLines } from "@/features/requests/services/presentation";
import type { RequestUpdate } from "@/domain/models";
import { Resend } from "resend";
import { privilegedDatabase } from "@/lib/database/server";
import { localMode } from "@/lib/security/requests";
import { notificationEmail } from "@/lib/email/templates";
type Event = {
  id: string;
  event_type: string;
  recipient: "agent" | "sales";
  related_agent_id: string;
  related_client_profile_id: string;
  related_request_id: string | null;
  attempt_count: number;
  lease_token: string;
  request_update_id: string | null;
};
export async function processNotifications() {
  const db = privilegedDatabase();
  const test = process.env.EMAIL_ADAPTER === "test";
  if (test && !localMode())
    throw new Error("Test email adapter is local-only.");
  if (
    !test &&
    (!process.env.RESEND_API_KEY ||
      !process.env.EMAIL_FROM ||
      !process.env.SALES_NOTIFICATION_EMAIL)
  )
    throw new Error("Email configuration incomplete.");
  const { data, error } = await db.rpc("claim_notifications");
  if (error) throw new Error("Outbox could not be claimed.");
  let sent = 0;
  let failed = 0;
  for (const e of (data ?? []) as Event[]) {
    try {
      const { data: a, error: ae } = await db
        .from("agent_accounts")
        .select("email,agency_name,status_update_emails_enabled")
        .eq("id", e.related_agent_id)
        .single();
      const { data: p, error: pe } = await db
        .from("client_profiles")
        .select("display_name")
        .eq("id", e.related_client_profile_id)
        .single();
      if (ae || pe) throw new Error("Related record unavailable");
      if (
        e.event_type === "status_changed" &&
        !a.status_update_emails_enabled
      ) {
        await db
          .from("notification_events")
          .update({ delivery_status: "cancelled" })
          .eq("id", e.id)
          .eq("lease_token", e.lease_token);
        continue;
      }
      let requestNumber: string | undefined;
      let changes: string[] = [];
      if (e.related_request_id) {
        const { data: r, error: re } = await db
          .from("requests")
          .select("request_number")
          .eq("id", e.related_request_id)
          .single();
        if (re) throw new Error("Request unavailable");
        requestNumber = r.request_number;
      }
      if (e.request_update_id) {
        const { data: u, error: ue } = await db
          .from("request_updates")
          .select("changes,note")
          .eq("id", e.request_update_id)
          .single();
        if (ue) throw new Error("Update unavailable");
        changes = updateLines(u as Pick<RequestUpdate, "changes" | "note">);
      }
      const url = new URL(
        e.recipient === "sales"
          ? e.related_request_id
            ? "/sales/requests/" + e.related_request_id
            : "/sales/opportunities"
          : "/agent/clients/" +
              e.related_client_profile_id +
              (e.related_request_id ? "/requests/" + e.related_request_id : ""),
        process.env.NEXT_PUBLIC_APP_URL,
      ).href;
      const template = notificationEmail({
        event: e.event_type,
        recipient: e.recipient,
        agentEmail: a.email,
        agency: a.agency_name,
        reference: p.display_name,
        requestNumber,
        changes,
        url,
      });
      let providerId = "local-test-" + e.id;
      if (!test) {
        const result = await new Resend(process.env.RESEND_API_KEY).emails.send(
          {
            from: process.env.EMAIL_FROM!,
            to:
              e.recipient === "sales"
                ? process.env.SALES_NOTIFICATION_EMAIL!
                : a.email,
            ...template,
          },
          // The event survives worker leases/retries; changing this key can duplicate a delivery.
          { idempotencyKey: e.id },
        );
        if (result.error || !result.data)
          throw new Error("Email provider rejected delivery");
        providerId = result.data.id;
      }
      const { error: ackError } = await db
        .from("notification_events")
        .update({
          delivery_status: "sent",
          sent_at: new Date().toISOString(),
          provider_message_id: providerId,
          last_error: null,
        })
        .eq("id", e.id)
        .eq("lease_token", e.lease_token);
      if (ackError) throw new Error("Delivery acknowledgement failed");
      sent++;
    } catch {
      failed++;
      await db
        .from("notification_events")
        .update({
          delivery_status: e.attempt_count >= 5 ? "failed" : "pending",
          not_before: new Date(
            Date.now() + Math.min(3600, 30 * 2 ** e.attempt_count) * 1000,
          ).toISOString(),
          last_error: "Delivery failed; verify provider and configuration.",
        })
        .eq("id", e.id)
        .eq("lease_token", e.lease_token);
    }
  }
  return { sent, failed, testAdapter: test };
}
