import { z } from "zod";
const environmentSchema = z.object({
  APP_ENV: z.enum(["local", "preview", "production"]),
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1)
    .refine(
      (k) => !k.startsWith("sb_secret_"),
      "A secret key must never be public.",
    ),
});
export function validateEnvironment(input: Record<string, string | undefined>) {
  const result = environmentSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      "Application environment is incomplete or invalid. Check .env.example.",
    );
  const e = result.data;
  if (
    e.APP_ENV !== "local" &&
    (!e.NEXT_PUBLIC_APP_URL.startsWith("https://") ||
      !e.NEXT_PUBLIC_SUPABASE_URL.startsWith("https://"))
  )
    throw new Error("Hosted environments require HTTPS.");
  if (
    e.APP_ENV === "local" &&
    (Boolean(input.VERCEL) ||
      !["localhost", "127.0.0.1"].includes(
        new URL(e.NEXT_PUBLIC_APP_URL).hostname,
      ))
  )
    throw new Error("Local adapters cannot be enabled on hosted deployments.");
  return e;
}
