import "server-only";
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
        .select("client_reference_number")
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
      const url = new URL(
        e.recipient === "sales"
          ? e.related_request_id
            ? "/sales/requests/" + e.related_request_id
            : "/sales/opportunities"
          : "/agent/clients/" + e.related_client_profile_id,
        process.env.NEXT_PUBLIC_APP_URL,
      ).href;
      const template = notificationEmail({
        event: e.event_type,
        recipient: e.recipient,
        agentEmail: a.email,
        agency: a.agency_name,
        reference: "Client " + p.client_reference_number,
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
