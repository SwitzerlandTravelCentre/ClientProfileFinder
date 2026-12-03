export type FunnelEvent =
  | "landing_view"
  | "first_slider"
  | "expanded"
  | "save_clicked"
  | "request_clicked"
  | "otp_started"
  | "otp_verified"
  | "account_created"
  | "profile_saved"
  | "request_started"
  | "request_submitted";
export function track(event: FunnelEvent) {
  if (typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent("stc:funnel", { detail: { event } }));
}
