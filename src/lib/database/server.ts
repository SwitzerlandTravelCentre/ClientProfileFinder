import "server-only";
import { validateEnvironment } from "@/config/environment";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
export function configured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
export async function database() {
  if (!configured())
    throw new Error("Configure Supabase to enable accounts and persistence.");
  validateEnvironment(process.env);
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (values) => {
          try {
            values.forEach(({ name, value, options }) =>
              jar.set(name, value, options),
            );
          } catch {
            /* Server components use the proxy for session refresh. */
          }
        },
      },
    },
  );
}
export function privilegedDatabase() {
  // This client bypasses RLS. Keep user reads/writes on database(); use it only for worker/rate operations.
  validateEnvironment(process.env);
  if (!process.env.SUPABASE_SECRET_KEY)
    throw new Error("Server database configuration is missing.");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
