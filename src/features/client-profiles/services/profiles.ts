import "server-only";
import { notFound } from "next/navigation";
import { requireAgent } from "@/lib/auth/session";
import type { Profile, Agent, ClientRequest, Activity } from "@/domain/models";
// Match authenticated column grants: select("*") would include private assignment fields and fail.
export const requestColumns =
  "request_number,original_submission,changes_pending_review,last_agent_update_at,last_reviewed_at,agent_update_version,id,client_profile_id,request_type,input_method,title,message,travel_timing_type,travel_timing_details,traveller_count_category,contact_method,contact_phone,submitted_profile_snapshot,submitted_description_snapshot,submitted_profile_version,status,created_at,updated_at";
export async function getAgentWorkspace() {
  const db = await requireAgent();
  const [a, p, r, activity] = await Promise.all([
    db.from("agent_accounts").select("*").single(),
    db
      .from("client_profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    db
      .from("requests")
      .select(requestColumns)
      .order("created_at", { ascending: false }),
    db
      .from("activities")
      .select("client_profile_id,created_at,event_type")
      .in("event_type", [
        "profile_created",
        "profile_updated",
        "request_submitted",
        "status_changed",
      ]),
  ]);
  if (a.error || p.error || r.error || activity.error)
    throw new Error("Could not load workspace.");
  return {
    activity: activity.data as Pick<
      Activity,
      "client_profile_id" | "created_at" | "event_type"
    >[],
    agent: a.data as Agent,
    profiles: p.data as Profile[],
    requests: r.data as unknown as ClientRequest[],
  };
}
export async function getClientProfile(id: string) {
  const db = await requireAgent();
  const { data, error } = await db
    .from("client_profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) notFound();
  return data as Profile;
}
export async function getClientRequests(id: string) {
  const db = await requireAgent();
  const { data, error } = await db
    .from("requests")
    .select(requestColumns)
    .eq("client_profile_id", id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load requests.");
  return data as unknown as ClientRequest[];
}
export async function getActivities(id: string) {
  const db = await requireAgent();
  const { data, error } = await db
    .from("activities")
    .select("*")
    .eq("client_profile_id", id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load updates.");
  return data as Activity[];
}
