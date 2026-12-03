# Security model

Use verified Supabase email OTP for travel agents and staff. No passwords, social login, traveller accounts or production authentication bypass exists. Email OTP is eight digits (`src/config/auth.ts`, `supabase/config.toml`); local expiry is one hour. Staff authenticator TOTP is six digits. Verify the hosted email length/expiry and SMTP templates independently. Email ownership does not establish professional accreditation.

## Authorisation

Every private layout and every mutation checks authentication server-side. PostgreSQL functions independently check ownership or active staff membership plus JWT AAL2. Agent writes cannot transfer ownership, change Sales statuses, assign staff or modify notification events. Public registration cannot set staff roles.

Privileged keys are only referenced in server-only modules. Browser-facing environment keys are publishable only. The normal user database client uses the user's session, including for RLS-protected reads. The worker and rate limiter use a separate service client.

Staff access is bootstrapped through an authorised SQL administrator with `scripts/bootstrap-staff.sql`. Only verified Auth emails `fabian.bryner@stc.ch`, `markus.kohli@stc.ch` and `clemens.bartlome@stc.ch` are eligible, with case-insensitive exact matching. The canonical list is in migration `202612020003_staff_allowlist.sql`; changing it requires a new migration. `can_access_staff()` checks current email and active membership before MFA; `is_staff()` additionally requires AAL2 for all Sales RPCs. Existing out-of-list staff rows retain audit references but no longer grant access. Subsequent access changes require an active admin session with MFA and are audited; activation outside the list is rejected in SQL. Self-modification is rejected. Staff are separate from agent workspaces, including inactive staff accounts. Agent self-registration remains open without an invitation.

## HTTP and abuse protection

Mutation Route Handlers enforce the configured same origin. Next.js SSR cookies and the proxy maintain verified Supabase sessions. Private responses are marked no-store. React renders free text as text; emails use plain text and do not interpolate raw HTML.

Server Zod validation checks IDs, answer ranges, field lengths, request options and timing. Call-request phone validation runs in SQL after resolving the stored account phone fallback. Account phone input itself currently only has a length bound. SQL constraints/RPC guards additionally enforce ownership, enums, ranges, immutability and references. Mutation RPC errors are mapped to user-facing messages.

CAPTCHA tokens are verified server-side with Cloudflare hostname checking. HTTP rate limits use atomic PostgreSQL buckets, HMAC-protected identifiers and separate OTP-send, OTP-verify, MFA and authenticated-write limits. `agent_command` also limits direct authenticated RPC writes; `sales_command` has no equivalent SQL rate limit. Supabase Auth endpoints remain subject to Supabase's own rate limits: configure those independently because HTTP endpoints can be called directly. The browser can also invoke granted business RPCs directly; HTTP validation is not a substitute for SQL guards (see CR-03 in [CODE_REVIEW.md](CODE_REVIEW.md)).

CAPTCHA omission and test email delivery are permitted only when APP_ENV=local, the configured app hostname is loopback and VERCEL is absent. Production requires explicit secrets and fails closed when missing. Do not set APP_ENV=local on shared deployments.

## Notification reliability

Worker entry requires a constant-time comparison with CRON_SECRET. Claims have leases and concurrent workers use SKIP LOCKED. Delivery uses a stable Resend idempotency key. When a final attempt loses its lease, the worker marks the event as failed, clears its lease and flags it for manual reconciliation. Sales shows the flag and the RPC rejects retry. Check provider records before deciding whether a delivery is still needed. Automatic claims stop 23 hours after event creation.

## Data retention and deletion

RETENTION_DAYS is an operational configuration value, default 730 in the example; it is a proposal pending privacy approval, not an automated deletion job. Archive is reversible and never deletes requests.

Only an authorised database owner can run `public.erase_agent_workspace(agent_account_id, expected_auth_user_id)` through SQL. It checks the identity pair, removes the target workspace, outbox and history in one transaction, and preserves the append-only guard for every other workspace. Ordinary application roles and the service key have no execute grant. Staff identities require a separate plan for assignments, reviews and actor references.

1. Verify the requesting agent, the approved retention and backup treatment, and both UUIDs. Pause and drain notification workers during the operation so an already claimed delivery cannot still be sent. A notification already delivered must be handled through the applicable downstream process.
2. Run `SELECT public.erase_agent_workspace('<agent-account-uuid>'::uuid, '<auth-user-uuid>'::uuid);` in an authorised SQL transaction. Confirm the intended workspace was erased, then commit. The transaction leaves a private hold on that Auth identity so existing sessions cannot recreate the workspace while Auth removal is pending.
3. After commit, hard-delete the same Auth identity through Supabase Auth administration. Deleting the Auth row clears the hold. If this step fails, resolve the Auth error and retry the Auth step. Document approval and completion outside the erased records.

Do not execute irreversible deletion automatically or interpret an archive request as deletion. Define backup retention and downstream processor deletion alongside database deletion.

## Verification limits

Embedded PostgreSQL tests exercise real grants/RLS/functions with synthetic JWT claims. They do not prove SMTP delivery, actual Supabase-issued AAL2 tokens, CAPTCHA validation or live provider behaviour. Run local/isolated Supabase integration and manual staff MFA before launch. Security review should include direct PostgREST/RPC access, not only UI checks.
