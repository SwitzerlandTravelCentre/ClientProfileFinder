# STC Signature · Client Finder

B2B MVP for professional travel agents: **Describe Client → Save Client → Review Client → Send Request → Follow Progress**. STC Signature contacts the agent. Travellers have no accounts or notification recipients.

Start with the task map below. [CODE_REVIEW.md](CODE_REVIEW.md) records the 2026-12-02 review, fixes and verification limits. Reports describe the checkout and environment tested at the time.

## Find the right code

| Change | Start here |
| --- | --- |
| Labels, status wording, theme | `src/config/content.ts`, `src/config/ui.ts`, `src/domain/statuses.ts`, `src/styles/` |
| Preferences and draft resume | `src/features/preference-finder/` |
| Profiles and requests | `src/features/client-profiles/`, `src/features/requests/`, `src/lib/validation/index.ts`, `src/app/api/agent/route.ts` |
| Login, MFA, access | `src/features/auth/`, `src/lib/auth/session.ts`, `src/app/api/auth/route.ts`, `src/proxy.ts` |
| Sales lists and updates | `src/app/sales/`, `src/features/sales/`, `src/app/api/sales/route.ts` |
| Atomic writes, RLS and grants | `supabase/migrations/` (apply every migration in filename order) |
| Email delivery and retries | `src/lib/notifications/processor.ts`, `src/lib/email/templates.ts`, SQL `claim_notifications`, `vercel.json` |

Read [AGENTS.md](AGENTS.md) for efficient repository work, [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries, [DATA_MODEL.md](DATA_MODEL.md) for SQL contracts and [SECURITY.md](SECURITY.md) for access and operational limits. Use [CUSTOMIZATION.md](CUSTOMIZATION.md) for detailed UI/config locations and [DEPLOYMENT.md](DEPLOYMENT.md) for releases.

## Local startup

Requires Node.js 24 and npm. In this repository:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Without environment configuration the public preference finder works; authentication and persistence explicitly report missing configuration. There is no fake authenticated workspace.

For full local functionality install Docker Desktop and the Supabase CLI, then:

```sh
npx supabase start
npx supabase db reset
```

Copy `.env.example` to `.env.local`. Supply the local API URL, publishable/anon development key and server secret/service-role development key from `npx supabase status`. Keep the implementation's environment variable names. Use only local keys in local development.

Set a random `CRON_SECRET` and `RATE_LIMIT_SECRET`. With `APP_ENV=local`, a loopback app URL and no Vercel deployment, CAPTCHA can be omitted and `EMAIL_ADAPTER=test` records synthetic deliveries without sending mail. Authentication still uses real local Supabase OTP. Read codes in http://127.0.0.1:54324. The OTP template displays the actual provider token; local configuration uses eight digits and a one-hour expiry. Verify hosted settings separately. SMTP is not needed for this local inbox.

Create synthetic accounts with addresses such as `agent-one@example.test`. Never use real traveller data for development.

## Verification

Choose checks by the change; the full checklist below is for broad reviews/releases.

| Scope | Focused check |
| --- | --- |
| Wording/documentation/comments | Inspect uses and `git diff --check`; no full browser rerun |
| Preferences, drafts, request validation/presentation | `npx vitest run tests/unit/domain.test.ts tests/unit/refinement.test.ts` |
| Environment validation | `npx vitest run tests/unit/environment.test.ts` |
| SQL permissions, staff access, ownership, request lifecycle | `npx vitest run tests/integration/database.test.ts tests/integration/refinement.test.ts tests/integration/staff-access.test.ts` |
| Public UI | `npx playwright test tests/e2e/public.spec.ts` |
| Agent/Sales journey with isolated synthetic accounts | `npm run test:flows` |
| Cross-cutting changes or review | Lint, typecheck, all Vitest tests, relevant E2E, build; security review also `npm audit --omit=dev` |

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:flows
npx supabase test db
```

Unit tests cover interpretation, drafts, request validation and email content. Integration tests execute the actual migration against embedded PostgreSQL (PGlite), using synthetic Auth users and JWT claims; they exercise actual grants, RLS and transaction functions, but do not emulate Supabase Auth networking.

Public Playwright tests run against the actual Next.js server on desktop and mobile. The real OTP browser scenario requires local Supabase: set `RUN_SUPABASE_E2E=1` when running Playwright. It is explicitly skipped otherwise. `npm run test:flows` separately runs the complete agent/Sales browser workflow against a loopback fixture backed by the real PostgreSQL migrations and RLS. This fixture simulates Supabase Auth/REST and never proves real OTP delivery, Turnstile, or MFA enrolment; it is not part of the application or a production authentication bypass.

For public and workflow checks together in an isolated PowerShell child process:

```powershell
pwsh -NoProfile -Command '$env:FLOW_FIXTURE="1"; npx playwright test tests/e2e/public.spec.ts tests/e2e/request-flow.spec.ts'
```

The fixture needs ports 3000 and 54329 free and refuses to reuse servers. Run browser tests and builds sequentially because both write `.next`. A missing Chromium executable or sandbox-denied launch is a test-environment failure, not an application assertion; install the matching browser and rerun with appropriate local access. PGlite and the fixture do not reproduce PostgREST's configured row cap (`supabase/config.toml`).

## Operational notes

- Run the authenticated `GET /api/cron/notifications` endpoint every five minutes; send `Authorization: Bearer <CRON_SECRET>`.
- Initial staff administrator setup: `scripts/bootstrap-staff.sql` through an authorised database administrator. Staff then sign in and enrol in TOTP at `/auth/mfa`.
- All credentials remain outside Git. No deployment or production secrets are provisioned by this repository.
- Main application language is English, as specified in the product brief.
- Commit the lockfile. Use `npm ci` in CI/deployments.

Release-specific material: [PRIVACY_LAUNCH_CHECKLIST.md](PRIVACY_LAUNCH_CHECKLIST.md). Historical evidence: [TEST_REPORT.md](TEST_REPORT.md) and [REFINEMENT_REPORT.md](REFINEMENT_REPORT.md).
