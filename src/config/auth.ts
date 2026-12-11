// Keep in sync with supabase/config.toml; verify hosted settings separately. Staff TOTP remains six digits.
export const emailOtpLength = 8;
export const emailOtpPattern = `[0-9]{${emailOtpLength}}`;
export const resendCooldownSeconds = 60;
export const logoutStateEvent = "stc:logout-state";

export type SessionStatus = {
  remainingMs: number;
  canExtend: boolean;
};
