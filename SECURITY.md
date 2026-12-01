# Security model

Use verified Supabase email OTP for travel agents and staff. No passwords, social login, traveller accounts or production authentication bypass exists. Six-digit OTP length/expiry and SMTP templates must be configured in Supabase. Email ownership does not establish professional accreditation.

## Authorisation

Every private layout and every mutation checks authentication server-side. PostgreSQL functions independently check ownership or active staff membership plus JWT AAL2. Agent writes cannot transfer ownership, change Sales statuses, assign staff or modify notification events. Public registration cannot set staff roles.

Privileged keys are only referenced in server-only modules. Browser-facing environment keys are publishable only. The normal user database client uses the user's session, including for RLS-protected reads. The worker and rate limiter use a separate service client.

Staff access is bootstrapped through an authorised SQL administrator with `scripts/bootstrap-staff.sql`. Subsequent access changes require an active admin session with MFA and are audited. Self-modification is rejected. Staff are separate from agent workspaces, including inactive staff accounts.

## HTTP and abuse protection

Mutation Route Handlers enforce the configured same origin. Next.js SSR cookies and the proxy maintain verified Supabase sessions. Private responses are marked no-store. React renders free text as text; emails use plain text and do not interpolate raw HTML.

Server Zod validation checks IDs, answer ranges, field lengths, request options, phone-only-on-call and timing. SQL constraints/RPC guards additionally enforce ownership, enums, ranges, immutability and references. Errors returned to clients omit SQL internals.

CAPTCHA tokens are verified server-side with Cloudflare hostname checking. Rate limits use atomic PostgreSQL buckets, HMAC-protected identifiers and separate OTP-send, OTP-verify, MFA and authenticated-write limits. The database mutation function also limits direct authenticated RPC writes. Supabase Auth endpoints remain subject to Supabase's own rate limits: configure those independently because HTTP endpoints can be called directly.

CAPTCHA omission and test email delivery are permitted only when APP_ENV=local, the configured app hostname is loopback and VERCEL is absent. Production requires explicit secrets and fails closed when missing. Do not set APP_ENV=local on shared deployments.

## Notification reliability

Worker entry requires a constant-time comparison with CRON_SECRET. Claims have leases; concurrent workers use SKIP LOCKED. Delivery uses a stable Resend idempotency key. Retries stop before the provider's 24-hour deduplication window; older failed/ambiguous deliveries require operator reconciliation. Do not blindly resend uncertain deliveries after that window.

## Data retention and deletion

RETENTION_DAYS is an operational configuration value, default 730 in the example; it is a proposal pending privacy approval, not an automated deletion job. Archive is reversible and never deletes requests.

For an approved deletion request: verify the requesting agent through the authenticated email; check legal retention obligations; take the authorised backup; identify all profiles through agent_id; remove their outbox events and activities; remove requests, opportunities and profiles; remove the agent account; remove the Auth identity last using Supabase administration. Perform dependent database deletes in a transaction. Document approval and completion outside deleted personal records. Staff identities need assignment reassignment before removal.

Do not execute irreversible deletion automatically or interpret an archive request as deletion. Define backup retention and downstream processor deletion alongside database deletion.

## Verification limits

Embedded PostgreSQL tests exercise real grants/RLS/functions with synthetic JWT claims. They do not prove SMTP delivery, actual Supabase-issued AAL2 tokens, CAPTCHA validation or live provider behaviour. Run local/isolated Supabase integration and manual staff MFA before launch. Security review should include direct PostgREST/RPC access, not only UI checks.
