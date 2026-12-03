# Deployment and operations

No public deployment is performed automatically by development work. Obtain explicit authorisation before deploying or configuring production secrets.

## Environments

Use a separate local Supabase stack, isolated preview Supabase project and production project. Never give pull-request previews production database or email credentials. Set NEXT_PUBLIC_APP_URL to the exact preview/production origin. Use APP_ENV=preview or production outside loopback development.

## Environment variables

| Variable                             | Required use                                            |
| ------------------------------------ | ------------------------------------------------------- |
| NEXT_PUBLIC_SUPABASE_URL             | Supabase API URL                                        |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public browser/API key; current publishable convention  |
| SUPABASE_SECRET_KEY                  | Secret server key for outbox and shared rate limiting   |
| NEXT_PUBLIC_APP_URL                  | Exact trusted application origin and secure email links |
| APP_ENV                              | local, preview or production                            |
| RESEND_API_KEY                       | Application email delivery                              |
| EMAIL_FROM                           | Verified sender address                                 |
| SALES_NOTIFICATION_EMAIL             | Internal Sales recipient, never a traveller             |
| NEXT_PUBLIC_TURNSTILE_SITE_KEY       | Browser CAPTCHA site key                                |
| TURNSTILE_SECRET_KEY                 | Server CAPTCHA verification                             |
| CRON_SECRET                          | Random high-entropy scheduler secret                    |
| RATE_LIMIT_SECRET                    | Random HMAC secret for rate-limit identities            |
| EMAIL_ADAPTER                        | test only on local loopback; use resend elsewhere       |
| RETENTION_DAYS                       | Proposed operational retention, subject to approval     |

Copy names exactly from .env.example. Local Supabase CLI versions may expose anon/service_role keys; those are acceptable only as local development values under the named variables. Hosted projects should use their current publishable/secret keys.

## Supabase

1. Create an authorised isolated project and select approved region/processing arrangements.
2. Link the CLI to that project with `npx supabase link --project-ref <project-ref>`. With Supabase CLI v3, review the target and pending migrations with `npx supabase db push --remote=<project-ref> --dry-run`, then apply with `npx supabase db push --remote=<project-ref>`.
3. Apply migrations to previews first. Run `npx supabase test db` on the local stack.
4. Keep email OTP at the verified eight digits, one-hour expiry and self-registration. Configure production SMTP and the provided Token template for both confirmation and magic-link email.
5. Configure exact site/redirect URLs, Auth rate limits and TOTP MFA.
6. Bootstrap the first staff administrator through the SQL editor, then verify enrolment, AAL1 denial and AAL2 access.
7. Verify RLS and grants through an agent session, not the privileged dashboard.

## GitHub and Vercel

The source repository is SwitzerlandTravelCentre/ClientProfileFinder. Develop on codex/* feature branches and review before merging to main. CI checks lint, types, domain/database tests, production build and public desktop/mobile browser scenarios.

After authorisation, import this repository through Vercel's standard Git integration. Use Next.js detection and Node.js 24. Production branch is main; use feature branches for previews. Add environment-specific values through Vercel settings, never Git.

vercel.json declares a five-minute outbox cron. Confirm the selected plan supports this frequency. If unavailable, use an approved scheduler to call the same protected endpoint, or an operator-triggered authenticated call until scheduling is established. Pending events remain durable; do not launch without an active processing arrangement.

The endpoint is GET /api/cron/notifications and expects Authorization: Bearer CRON_SECRET. Verify saving a synthetic client queues no immediate email. A submitted request must queue internal and agent confirmations; a request update or note must queue one Sales email. Never send notifications to travellers.

Vercel Cron runs on production deployments. The internal preview uses the `clientprofilefinder-preview-notifications` Supabase Cron job every five minutes. It reads the preview secret from Supabase Vault and sends `x-cron-timestamp` (Unix seconds) and `x-cron-signature` (hex HMAC-SHA256 of `clientprofilefinder-preview-notifications:<timestamp>`). Use the same secret for the preview's `CRON_SECRET`. Keep the job paused until the sender, recipients and pre-existing queued deliveries are ready. Check the HTTP response as well as the cron run status, because a successful cron run only means it queued the HTTP call.

## Launch verification

### Public internal-test link

In the Vercel project's **Deployment Protection** settings, disable **Vercel Authentication** and save to make test links reachable without a Vercel account. This applies to existing deployments in the project too. Check for separate password/IP protection and verify the actual shared URL in a signed-out private browser. This is a hosted project setting, not the `public` build/source setting in `vercel.json`.

Before testing authenticated journeys, apply migration `202612020003_staff_allowlist.sql` before deploying the matching application. Keep Supabase email self-registration enabled for all agents; no invitation link is required. Provision verified Auth users and active staff memberships for `fabian.bryner@stc.ch`, `markus.kohli@stc.ch` and `clemens.bartlome@stc.ch`; retain existing roles and use `sales` for new non-admin staff. Email eligibility alone does not grant a role. Bootstrap the first admin with `scripts/bootstrap-staff.sql`, then manage additional staff from Sales. All staff still require TOTP MFA.

For the shared origin, confirm `NEXT_PUBLIC_APP_URL`, Supabase site/redirect URLs, SMTP delivery to the test agents, Turnstile hostname configuration and the environment variables above. Verify notification delivery and the scheduler when testing Send Request. Vercel's public access does not remove application login or data access controls.

Reference: [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication).

Run the full checks in README. Enable RUN_SUPABASE_E2E=1 only with local Supabase and Inbucket to exercise real OTP. Separately test configured SMTP, Resend, Turnstile and staff MFA on the isolated preview environment. Public browser tests and PGlite tests do not verify those remote integrations.

Use synthetic agents and client aliases. Confirm two accounts cannot query each other's records via direct REST/RPC calls. Confirm the agent cannot select assignment columns or internal activity and that older request snapshots survive profile changes.

## Monitoring and recovery

Monitor Vercel errors, Supabase Auth/database health, failed outbox events, provider bounce/suppression reports and scheduler freshness. Log event identifiers/statuses, never OTPs, tokens or private free text. Sales shows failed notifications among the latest 200 events; operations should also inspect pending-event age and failures across the entire table.

An email failure leaves the opportunity/request intact. Retry only within the deduplication window; reconcile older ambiguous delivery in the provider dashboard before deliberate resend.

Rollback application releases through Vercel's previous known-good deployment. Prefer forward database fixes. Back up before schema changes and document compatibility; never reverse a data migration by deleting live records. Test restore procedures with isolated data.

## Reference documentation

- Next.js installation: https://nextjs.org/docs/app/getting-started/installation
- Supabase SSR: https://supabase.com/docs/guides/auth/server-side
- Supabase API keys: https://supabase.com/docs/guides/api/api-keys
- Resend idempotency: https://resend.com/docs/dashboard/emails/idempotency-keys
