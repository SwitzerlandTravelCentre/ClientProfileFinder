# STC Signature · Client Finder

B2B MVP for professional travel agents: **Describe Client → Save Client → Review Client → Send Request → Follow Progress**. STC Signature contacts the agent. Travellers have no accounts or notification recipients.

See [REFINEMENT_REPORT.md](REFINEMENT_REPORT.md) for the December 2026 implementation, verification and rollout requirements.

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

Set a random `CRON_SECRET` and `RATE_LIMIT_SECRET`. With `APP_ENV=local`, a loopback app URL and no Vercel deployment, CAPTCHA can be omitted and `EMAIL_ADAPTER=test` records synthetic deliveries without sending mail. Authentication still uses real local Supabase OTP. Read codes in http://127.0.0.1:54324. The OTP template displays the actual provider token; local configuration and the verified hosted project use eight digits and a one-hour expiry. SMTP is not needed for this local inbox.

Create synthetic accounts with addresses such as `agent-one@example.test`. Never use real traveller data for development.

## Verification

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

## Operational notes

- Run the authenticated `GET /api/cron/notifications` endpoint every five minutes; send `Authorization: Bearer <CRON_SECRET>`.
- Initial staff administrator setup: `scripts/bootstrap-staff.sql` through an authorised database administrator. Staff then sign in and enrol in TOTP at `/auth/mfa`.
- All credentials remain outside Git. No deployment or production secrets are provisioned by this repository.
- Main application language is English, as specified in the product brief.
- Commit the lockfile. Use `npm ci` in CI/deployments.

See [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_MODEL.md](DATA_MODEL.md), [SECURITY.md](SECURITY.md), [CUSTOMIZATION.md](CUSTOMIZATION.md), [DEPLOYMENT.md](DEPLOYMENT.md), [PRIVACY_LAUNCH_CHECKLIST.md](PRIVACY_LAUNCH_CHECKLIST.md) and [TEST_REPORT.md](TEST_REPORT.md).
