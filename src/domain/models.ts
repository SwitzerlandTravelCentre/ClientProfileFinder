import type { Answers } from "@/features/preference-finder/config/sliders";
export interface Agent {
  id: string;
  auth_user_id: string;
  email: string;
  name: string | null;
  agency_name: string | null;
  phone: string | null;
  preferred_contact_method: string | null;
  status_update_emails_enabled: boolean;
  created_at: string;
  updated_at: string;
}
export interface Profile {
  id: string;
  agent_id: string;
  display_name: string;
  client_reference_number: number;
  notes: string;
  slider_answers: Answers;
  generated_description: string;
  edited_description: string | null;
  description_mode: "custom" | "generated";
  description_history: string[];
  status: "active" | "archived";
  version: number;
  created_at: string;
  updated_at: string;
}
export interface ClientRequest {
  id: string;
  client_profile_id: string;
  request_type: "consultation" | "journey";
  input_method: string;
  title: string;
  message: string;
  travel_timing_type: string;
  travel_timing_details: Record<string, string>;
  traveller_count_category: string;
  contact_method: string;
  contact_phone: string;
  submitted_profile_snapshot: Answers | null;
  submitted_description_snapshot: string | null;
  status: keyof typeof import("./statuses").requestStatuses;
  created_at: string;
  updated_at: string;
}
export interface Opportunity {
  id: string;
  client_profile_id: string;
  status: string;
  assigned_staff_id: string | null;
  contact_invitation_at: string;
  first_contacted_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface Activity {
  id: string;
  agent_id: string;
  client_profile_id: string;
  request_id: string | null;
  event_type: string;
  visibility: string;
  note: string | null;
  new_status: string | null;
  previous_status: string | null;
  created_at: string;
}
export interface Staff {
  id: string;
  auth_user_id: string;
  role: "sales" | "admin";
  active: boolean;
}
export interface Notification {
  id: string;
  event_type: string;
  delivery_status: string;
  attempt_count: number;
  created_at: string;
}
export interface SalesData {
  agents: Agent[];
  profiles: Profile[];
  requests: (ClientRequest & { assigned_staff_id: string | null })[];
  opportunities: Opportunity[];
  activities: Activity[];
  staff: Staff[];
  notifications: Notification[];
}
export const activeDescription = (p: Profile) =>
  p.description_mode === "custom"
    ? (p.edited_description ?? "")
    : p.generated_description;
