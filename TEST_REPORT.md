# Implementation and verification report

Verification date: 2026-12-01 (Europe/Zurich).

## Implemented

- Next.js App Router, strict TypeScript, Tailwind and central CSS tokens.
- Ten configurable sliders, five initially visible, explicit unanswered/balanced distinction, keyboard controls, reset and seven-day local drafts.
- Supabase email OTP integration, pending Save/Request restoration, returning-agent workspace and staff TOTP enrolment/verification.
- Independent client profiles, per-agent readable references, editing/renaming/archiving/unarchiving, deterministic descriptions, manual text preservation and recoverable prior descriptions.
- Consultation/journey requests using text, saved profile or request-specific preferences, immutable historical snapshots and repeat-submit protection.
- Searchable Sales lists/details, agent contact information, assignments, statuses, private notes, activity history, operational counts and admin-only staff access management.
- Relational schema/RLS/grants, atomic mutation functions, contact invitation evidence, rate limiting, CAPTCHA interface, outbox, Resend adapter, retries and authorised retry workflow.
- Local Supabase config/inbox template, safe local email test adapter, CI workflow, Vercel cron declaration and setup/privacy/security/customisation documentation.

## Executed checks

| Check | Result | Scope |
|---|---|---|
| Vitest | 37 passed, 3 files | Domain validation/interpretation/drafts/email templates/environment isolation and embedded PostgreSQL integration |
| Playwright | 6 passed, 2 explicitly skipped | Actual public Next.js UI on desktop Chromium and mobile Chromium emulation; public Save/Request navigation, draft restoration, protected-route redirects and horizontal overflow |
| Next.js production build | Passed | All routes compile; TypeScript validation and page generation completed |
| ESLint | Passed after corrections | Application, tests and configuration |
| npm audit | 0 vulnerabilities after dependency updates | Installed lockfile at implementation time |
| Visual review | Completed | Desktop and mobile public finder screenshots |

The first browser run was interrupted by a development-server restart during formatting. The subsequent unchanged-source run passed all six public scenarios. This was not treated as a passing first run.

## Security and reliability evidence

The integration suite runs the actual migration on PGlite, an embedded PostgreSQL engine. It supplies a small synthetic auth schema and synthetic JWT claims for role testing. It verifies:

- Seven distinct client profiles and references under one account.
- Exactly one opportunity per profile, profile/request retry deduplication.
- Agent-to-agent isolation, direct-write denial and anonymous access denial.
- Rejection of invalid preference values with transaction rollback.
- Preservation of custom descriptions, prior text and request snapshots.
- Request-specific preferences leaving the master unchanged.
- Staff AAL1 denial, AAL2 access, private assignments and internal notes.
- Archive/history retention, later-session access and another account remaining unchanged.
- Agent phone requirement, text-first journeys and optional status notifications.
- Outbox persistence, claims, delayed-profile-notification cancellation and logical agent/Sales recipients.
- Atomic rate limits and denial of public access to privileged worker helpers.
- Rejection of public secret keys, insecure hosted origins and hosted use of local adapters.

This is real PostgreSQL policy/function execution, not a JavaScript mock of database ownership. Auth identities/claims are synthetic; it is not proof of real Supabase token issuance or MFA.

## Not executed / launch blockers

- Docker is unavailable on the development machine, so the local Supabase stack and pgTAP suite were not run.
- The two desktop/mobile real-OTP scenarios require RUN_SUPABASE_E2E=1 plus local Supabase/Inbucket and are skipped otherwise.
- No hosted Supabase project, migration, SMTP delivery, Resend delivery, Cloudflare CAPTCHA challenge, real staff MFA session or Vercel scheduler was provisioned or exercised.
- Concurrent multi-session database lock contention was not load-tested.
- Authenticated agent/Sales browser workflows require verification against the configured isolated Supabase environment. Database-layer checks do not replace those browser checks.
- No production Core Web Vitals, scale or accessibility certification is claimed.
- Final privacy wording, hosting/processors, retention and operational ownership require company approval.
- No public deployment occurred.

## Safe local alternatives

The public finder works without credentials. Missing backend configuration is reported explicitly. There is no fake sign-in or mock production workspace. For full local functionality use Supabase with the local email inbox. The application-email test adapter is loopback-only and records synthetic provider IDs without sending mail.

The implementation is ready for configured integration testing; production acceptance remains conditional on the items above. See README.md for startup, DEPLOYMENT.md for all environment variables and setup, and CUSTOMIZATION.md for exact extension/design paths.
