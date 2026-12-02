// Matches hosted Supabase and supabase/config.toml. Staff TOTP remains six digits.
export const emailOtpLength = 8;
export const emailOtpPattern = `[0-9]{${emailOtpLength}}`;
export const resendCooldownSeconds = 60;
