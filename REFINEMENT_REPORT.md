# Client Finder refinement — 2 December 2026

## Implemented

- Existing Next.js/TypeScript/Supabase/Vercel architecture retained. Simplified English copy, navigation and forms; shared labels live in `src/config/content.ts` and `src/config/ui.ts`.
- Ten preferences default to balanced. “Don't know” preserves the position, disables the control and excludes it from descriptions. Old unanswered/missing preferences remain unknown. No database traffic or description regeneration on slider movement.
- One Save Client action below preferences, followed by authentication if needed and the saved client detail page. Saving keeps a Sales opportunity/activity, without creating a request or sending immediate Sales mail.
- Context-specific login, separate resend/change-email actions, cooldown and eight-digit validation. Local OTP settings match the hosted settings verified read-only: eight digits, 3,600 seconds. Both local email templates use the actual `{{ .Token }}`.
- Short request form automatically snapshots saved preferences and account contact details. Client rename and request submission are atomic; submitting does not change global account settings.
- Permanent random `SIG-` references, confirmations and operational client/request lists with instant client filtering and meaningful-activity ordering.
- Open-request timing/traveller updates, append-only notes, readable before/after history, immutable original submissions, separate pending-review state and Sales acknowledgement with reviewer/time.
- Ownership and staff MFA checks remain enforced in PostgreSQL; direct table writes remain unavailable to agents. Closed/confirmed requests reject normal edits and notes. Retries deduplicate history and outbox events; concurrent stale changes/reviews are rejected.
- Notifications include request number, client, agent and direct links. Update emails use the immutable update record. Internal Sales notes remain separate and private.

## Migration

`supabase/migrations/202612020001_client_flow.sql` is additive; the original migration is unchanged. It adds request references, original-submission snapshots, review/version columns, `request_updates`, outbox linkage, validation and immutable-history triggers, then replaces existing transactional RPC implementations.

Existing request UUIDs and preference snapshots are preserved. References are backfilled. Unknown historic account-contact details are explicitly marked unavailable. A transaction advisory lock, random UUID entropy, uniqueness constraint and retry loop protect reference allocation. New disclosures record `2026-12-v2`; historical disclosure versions remain unchanged.

## Main files

| Area                     | Files                                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy/navigation          | `src/config/content.ts`, `src/config/ui.ts`, `src/app/layout.tsx`                                                                              |
| Preferences/save         | `src/features/preference-finder/config/sliders.ts`, `components/Sliders.tsx`, `components/Finder.tsx`                                          |
| Authentication           | `src/config/auth.ts`, `src/features/auth/components/AuthForm.tsx`, `src/app/api/auth/route.ts`, `supabase/templates/otp.html`                  |
| Client overview/editing  | `src/features/client-profiles/components/ClientList.tsx`, `ProfileEditor.tsx`, `src/app/agent/clients/`                                        |
| Requests/history         | `src/features/requests/components/RequestForm.tsx`, `TimingFields.tsx`, `RequestActions.tsx`, `RequestHistory.tsx`, `services/presentation.ts` |
| Sales                    | `src/app/sales/`, `src/features/sales/components/ReviewChanges.tsx`                                                                            |
| Validation/notifications | `src/lib/validation/index.ts`, `src/lib/notifications/processor.ts`, `src/lib/email/templates.ts`                                              |

## Verification

| Check                                               | Result                                                                                                          |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm test`                                          | 54 passed across five files: unit/domain/environment checks and real PostgreSQL migration/RLS/RPC tests         |
| `npx playwright test tests/e2e/public.spec.ts`      | 8 passed: four scenarios each on desktop and mobile                                                             |
| `npm run test:flows`                                | 2 passed: complete agent/Sales lifecycle on desktop and mobile with the isolated PGlite/Auth fixture            |
| `npm run lint`                                      | Passed                                                                                                          |
| `npm run typecheck` and Next.js build type checking | Passed                                                                                                          |
| `npm run build`                                     | Passed; production route generation completed                                                                   |
| `git diff --check`                                  | Passed                                                                                                          |
| Visual inspection                                   | Public preference page and request form screenshots reviewed; browser assertions confirm no horizontal overflow |

The public screenshot run emitted a React development warning caused by Playwright temporarily setting the input caret style during screenshot capture. The lifecycle fixture also emits the existing Supabase SDK warning when its assurance-level helper reads session factors. Server identity checks still call `getUser`, and PostgreSQL independently enforces active staff and AAL2. Neither warning caused a failed check.

The database tests execute both actual migrations in PGlite with PostgreSQL roles, RLS, constraints and transactional functions. The upgrade test starts with legacy records and verifies that snapshots and ownership survive. The full browser workflow uses the real Next.js pages and RPCs with synthetic users and a local simulated Supabase Auth/REST service. It covers save → client detail → account contact reuse → atomic rename/request → confirmation → change/note → Sales review → closed request → private-note isolation on desktop and mobile.

The isolated fixture does **not** establish that hosted authentication, real SMTP delivery, Turnstile or TOTP enrolment works. No production data was modified. Live OTP/provider verification and pgTAP against a running Supabase stack remain release checks; Docker/Supabase local services were not available for that test in this session.

## External configuration and rollout

The changes are local and have not been pushed or deployed. Do not deploy this application version before applying its migration to the intended isolated preview database. Production deployment requires explicit authorisation.

1. Review the migration and take an appropriate backup of the intended target. Run the CLI dry-run, then apply to preview. Do not reset an existing remote database.
2. In Supabase Authentication → Emails, update **Confirm sign up** and **Magic link or OTP** to subject **Your STC Signature login code**, using `supabase/templates/otp.html` as the body. Hosted subjects are still the old versions; local configuration does not publish them automatically. Preserve SMTP credentials, sender and the eight-digit/one-hour settings. Avoid pushing the full local config to hosted Supabase because it contains localhost settings.
3. Deploy the feature branch as Vercel Preview with the existing scoped environment variables. No new application variables are required. Keep the existing Turnstile hostname and exact app URL.
4. Verify the existing notification worker configuration (`RESEND_API_KEY`, `EMAIL_FROM`, `SALES_NOTIFICATION_EMAIL`, `CRON_SECRET`) and its scheduler. Hosted email delivery was not exercised here. The existing Resend test-sender recipient restriction still applies until a domain is verified.
5. Run one real preview login and synthetic request/update through the configured providers, including Sales MFA, before promoting anything to production.

## Local verification

From the repository directory:

```powershell
npm ci
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npx playwright test tests/e2e/public.spec.ts
npm run test:flows
npm run build
```

`npm run test:flows` needs free local ports 3000 and 54329, creates only in-memory synthetic data and starts/stops its own servers. For actual local OTP, start the local Supabase stack, apply migrations, configure `.env.local` using `.env.example`, then run the existing live-auth scenario with `RUN_SUPABASE_E2E=1`. Use `npm run dev` to inspect the UI.

## Deployment readiness

Application and migration are prepared for coordinated preview rollout after the final checks. Hosted migration, email-template publication and real-provider smoke tests are not claimed complete. Existing pending local changes in `DEPLOYMENT.md` and `supabase/config.toml` were retained while updating the relevant setup text/settings.
