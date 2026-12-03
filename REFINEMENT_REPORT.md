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

## Hosted preview rollout — 2 December 2026

- Applied `202612020001_client_flow.sql` to the existing preview backend `gqhfrjtnawrcgqzjihli`. The direct PostgreSQL CLI connection stalled during login, so the exact migration and its migration-history entry were executed together in a transaction through the authenticated Supabase SQL API. Read-back confirms both migrations are registered. Both existing requests have a reference and original-submission snapshot; the request history table exists.
- Updated confirmation and magic-link/OTP subjects to **Your STC Signature login code** and both bodies to `supabase/templates/otp.html`. A minimal temporary configuration declared only these four properties. SMTP, OTP length/expiry and all other hosted settings were preserved; a second comparison reports everything up to date.
- Pushed application commit `0335bc1976b98959db7251a3548779423d845578` to `codex/b2b-mvp`. Vercel deployment `CYt7Pb9Zxe1PVVFKBqGGkwzsg1Mp` is **Ready**, environment **Preview**, with a 17-second build.
- Preview: https://stc-clientprofilefind-git-5d820a-clemensbartlome-2831s-projects.vercel.app/
- The hosted eight-digit OTP login was verified through the stable preview URL and reached My Clients. A synthetic client and request draft were opened, but the live request was not submitted: browser automation stopped when it could not verify the URL reliably. This was not a completed hosted request-flow test.
- Existing notification outbox contains four pending `request_submitted` events. Automatic notification delivery has not been established. Vercel cron schedules run on production deployments; preview requires an explicit test invocation or a separate scheduler. The Resend test-sender recipient restriction still applies until a domain is verified.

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

Hosted migration, both email templates and the earlier feature-branch preview rollout are complete. Hosted login was verified; complete hosted request submission and notification delivery remain unverified. Existing pending local changes in `DEPLOYMENT.md` and `supabase/config.toml` were retained while updating the relevant setup text/settings.

## Final UI and wording refinement — 2 December 2026

### Changes

- Consistent travel-agent labels: Talk to Us, Start Travel Request, Send Request, View Request Details and Update Travel Request. The agent footer now contains Privacy without the staff link; the protected Sales route and MFA checks remain available.
- Client detail retains Edit Client and adds a labelled pencil link that focuses the name field. Start Travel Request sits below the complete Client Preferences section.
- Request form uses the agreed questions and wishes placeholder, with Email/Phone/Either radio controls and existing account contact reuse. Atomic client renaming, request idempotency and validation are unchanged.
- Confirmation is separate from request management: short acknowledgement, reference, client, original message/contact, expandable submitted preferences and two clearly separated navigation actions. No travellers, update history or management controls appear there.
- Permanent details use the client name as H1, a secondary reference, labelled timing/traveller values (including unknown values), full preference snapshot, empty or populated history and per-update review status. Master-profile edits do not replace submitted text.
- My Clients uses linked client titles, immediate Status filtering, the latest request and known timing/count only. View all requests appears only for multiple requests; clients without requests offer Start Travel Request. Card heights follow content.
- Browser testing exposed an early-interaction hydration race. Public preference controls now become editable after the browser draft and submission key are initialized, preventing early slider values from being lost.

### Modified files for this revision

- `src/config/content.ts`, `src/config/ui.ts`, `src/styles/globals.css`, `src/app/layout.tsx`.
- `src/app/agent/clients/[id]/page.tsx`, `src/app/agent/clients/[id]/edit/page.tsx`, `src/app/agent/clients/[id]/requests/[requestId]/page.tsx`.
- `src/features/client-profiles/components/ClientList.tsx`, `src/features/client-profiles/components/ProfileEditor.tsx`, `src/features/preference-finder/components/Finder.tsx`.
- `src/features/requests/components/RequestForm.tsx`, `src/features/requests/components/RequestHistory.tsx`, `src/features/requests/config/options.ts`, `src/app/sales/[kind]/[id]/page.tsx`.
- `tests/e2e/public.spec.ts`, `tests/e2e/request-flow.spec.ts`, `tests/e2e/live-auth.spec.ts`, `REFINEMENT_REPORT.md`.

### Data and authentication

No new database migration or hosted data rewrite is required. The existing eight-digit OTP configuration and the two already-updated login mail templates remain unchanged. No changes to RLS, ownership, staff MFA, transactional RPCs, append-only audit history or notification processing are included.

### Verification and release status

Executed for this revision:

| Check                                                                       | Result                                                                                                                     |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                                                  | 54 passed in five files, including migration/ownership/RLS/RPC checks                                                      |
| `npm run test:flows`                                                        | 4 passed: two complete scenarios each on desktop and mobile                                                                |
| `npx playwright test tests/e2e/public.spec.ts --output=test-results/public` | 8 passed: public preferences, login context, eight-digit OTP and layouts                                                   |
| `npm run lint`                                                              | Passed without warnings after the final source change                                                                      |
| `npm run build`                                                             | Passed, including TypeScript and production route generation                                                               |
| `git diff --check`                                                          | Passed                                                                                                                     |
| Visual review                                                               | Desktop confirmation/form and desktop/mobile client views and request details reviewed; browser overflow assertions passed |

The acceptance scenarios are covered across the public browser tests (preferences/login/navigation), the expanded lifecycle tests (client editing, confirmation/details, snapshots, overview and Sales) and the retained PostgreSQL tests (atomic renaming, unique references, idempotency, historical data, audit history and agent isolation). The existing public screenshot caret warning and fixture-only Supabase session warning described above still occur; neither caused a failed check.

The separate `npm run typecheck` also passed. Application commit `20ce93b475282493dd0358159f8c35dcc9a720f1` was pushed to `codex/b2b-mvp`. GitHub's Vercel commit check reports **success — Deployment has completed** for deployment [9bERHWFh8ZzjWAXrxMkGRDnnfCi4](https://vercel.com/clemensbartlome-2831s-projects/stc-clientprofilefinder/9bERHWFh8ZzjWAXrxMkGRDnnfCi4).

The [stable branch preview](https://stc-clientprofilefind-git-5d820a-clemensbartlome-2831s-projects.vercel.app/) remains the test entry point. An unauthenticated HTTP smoke check redirects to Vercel Login, so it does not verify the deployed application's login/request flow. No production deployment was performed.

### Remaining operational limitations

Real hosted request submission and notification delivery have not been re-tested in this UI revision. The local lifecycle tests use real PostgreSQL migrations/RPCs with simulated Supabase Auth/REST and synthetic users; they do not prove delivery through Resend, hosted CAPTCHA or real staff TOTP enrolment. The Resend test sender remains limited to the account's permitted recipient until a domain is verified. Request-notification credentials and preview scheduling still require operational completion; login SMTP configuration alone does not configure the application's notification outbox.

### Local review

Run the commands in Local verification above. After `npm run dev`, check public preferences and login at `http://localhost:3000`. The self-contained `npm run test:flows` covers a full agent/Sales lifecycle, unknown timing/count, two requests on one client and a new client created from the public page on desktop and mobile. Generated screenshots are in `test-results/` and are not committed.
