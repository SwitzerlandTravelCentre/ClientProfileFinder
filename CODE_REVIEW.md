# Application review — 2026-12-02

The original review covered the application routes and components, SQL migrations, database privileges, the notification worker and test coverage. All six findings now have fixes in the working tree and targeted regression coverage. The original observations below describe the behavior before those fixes. The additional risks are tracked separately.

## Fixes and regression coverage

| Finding | Implemented change | Regression coverage |
| --- | --- | --- |
| CR-01 | Sales status filters submit stored IDs and display readable labels. | Browser selects “Request received,” verifies `status=new` and finds the matching request. |
| CR-02 | Requests and opportunities carry a separate Sales revision. The SQL command checks it under the write lock and the API returns HTTP 409 for stale edits. | Two browser tabs exercise the conflict. SQL tests cover stale and missing revisions, assignment, and absence of side effects. |
| CR-03 | `agent_command` rejects missing, null or mismatched profile versions. | SQL tests verify the profile and activity remain unchanged after invalid updates and a current update still succeeds. |
| CR-04 | Expired final delivery attempts move to failed and require provider reconciliation. The worker clears the old lease and Sales blocks a retry. | SQL tests cover final, active, renewable and aged leases, late acknowledgements, reporting and retry denial. |
| CR-05 | Browser storage failures preserve in-memory edits. Anonymous users get a recoverable message if the draft cannot survive sign-in. Authenticated profile and request writes work without browser storage. | Browser tests fill a slider with writes denied, verify Save recovers, and exercise authenticated saves and request submission with both storage areas inaccessible. |
| CR-06 | A database owner can erase one verified agent workspace transactionally. A private hold blocks recreation until the Auth identity is removed. See [SECURITY.md](SECURITY.md#data-retention-and-deletion) for the operation. | SQL tests cover denied application roles, a mismatched identity, transaction rollback, another workspace's isolation, and hold removal after Auth deletion. |

## Findings

### CR-01 · P2 · Sales status filter submits labels instead of IDs

Location: `src/app/sales/[kind]/page.tsx`, status `<option>` and `filtered` predicate.

The options omit `value={s}`. Selecting “Request received” submits that text, while filtering compares it to stored `new`. Requests disappear even when matching rows exist. Shared labels also affect opportunity states such as `contacted`; `in_discussion` becomes `in discussion`.

Reproduce: create a new request, open `/sales/requests`, select “Request received”, submit Search. The query is `status=Request+received`, and the list becomes empty. Fix: submit stable status IDs and keep labels presentation-only. Add a browser assertion that the matching row remains visible after filtering.

### CR-02 · P2 · Stale Sales forms overwrite newer status/assignment

Locations: `src/features/sales/components/SalesAction.tsx`; `supabase/migrations/202612020001_client_flow.sql`, `sales_command` opportunity/request branches (lines 207–219).

Sales submits the complete status and owner without an expected version. SQL locks the row but never compares the state the editor originally read. Two tabs can therefore overwrite each other: after one confirms a request, the other submits a note with its old `new` status and silently reopens the request, potentially triggering another status email. Assignment is vulnerable to the same lost update.

Reproduced against the real migrations: two sequential authorized commands, first `status: "confirmed"`, then a stale `status: "new"`, both succeeded; final status was `new`. Fix: add an optimistic revision for Sales-controlled fields, require it in the UI/API/RPC, and return a conflict without writes for stale submissions. Do not reuse `agent_update_version`, which represents a different workflow. Test competing editors and retry behavior.

### CR-03 · P2 · Direct profile RPC bypasses version checking with NULL

Location: `supabase/migrations/202612020001_client_flow.sql:142`, `agent_command('update', p)`.

`(p->>'version')::integer <> cp.version` evaluates to NULL when version is missing/null; the PL/pgSQL `IF` does not reject it. Authenticated users are granted direct execution, so the HTTP Zod requirement does not close this path. Ownership still holds; this is a stale-write/integrity bug, not cross-account access.

Reproduced as an authenticated agent: update its own profile with all normal fields but omit `version`. The name changed and version became 2. Fix: reject missing/null versions with `IS DISTINCT FROM` (as the request-update branch already does). In an additive migration, cover missing, null, stale and valid versions and assert rejected commands leave all rows unchanged.

### CR-04 · P2 · Fifth interrupted delivery remains unclaimable in processing

Locations: `supabase/migrations/202612010001_core.sql:234`, `claim_notifications`; current `sales_command('retry')` in the second migration.

Claiming increments `attempt_count`. If the worker dies after the fifth claim and before acknowledgement/error handling, the expired lease still has `delivery_status='processing'` and `attempt_count=5`. Future claims exclude it via `attempt_count<5`; manual retry accepts only `failed`. It stays stuck until the 23-hour age cleanup, at which point the manual retry window has also elapsed.

Reproduced: set a fresh event to processing, five attempts and `last_attempt_at=now()-interval '11 minutes'`; call `claim_notifications`. It is neither reclaimed nor marked failed. Fix: transition exhausted expired leases to an explicit terminal/reconciliation state and make that state operationally visible. Preserve the stable provider idempotency key and reconcile ambiguous sends before any resend. Test crashes before/after provider acceptance and acknowledgement.

### CR-05 · P2 · Browser storage failure breaks saving

Location: `src/features/preference-finder/components/Finder.tsx`, particularly the `localStorage.setItem` before the `save()` try/catch (lines 73–91).

Draft reads/writes/removals are not guarded. If storage is blocked or full, `save()` sets busy, throws before its handler, never redirects to login or sends the request, and leaves Save disabled without a form error. `readDraft` handles malformed JSON but cannot catch failures that occur while evaluating `localStorage.getItem` before the call. The request form also assumes session storage is available.

Reproduce in a fresh browser context by making `Storage.prototype.setItem` throw `QuotaExceededError`, then click Save Client. Fix: wrap storage access, keep in-memory form state usable, show a recoverable message when login-resume persistence is unavailable, and always release busy state on failure. Test disabled storage as well as normal draft resume.

### CR-06 · P2 · Administrative deletion path conflicts with immutable history

Location: `supabase/migrations/202612020001_client_flow.sql:61–75`; former deletion instructions in `SECURITY.md`.

`request_updates` has foreign keys to requests, agents and Auth identities; outbox rows can reference updates. The previous deletion order omitted updates. Even adding DELETE for updates fails because `immutable_request_history` rejects deletes for privileged callers too. Any client with update/note history therefore needs an explicit administrative erasure mechanism.

The original probe removed notification references inside a transaction, then attempted to delete a synthetic request's history as the database owner. PostgreSQL raised `Request history is append-only` and the transaction rolled back. The fix supplies a scoped procedure that preserves ordinary append-only access and handles workspace dependencies. Staff removal remains a separate operation.

## Additional risks and coverage gaps

- **Pagination / incomplete lists:** `getAgentWorkspace`, `getClientRequests`, `getActivities` and request-history queries do not paginate; local `supabase/config.toml` sets `max_rows=1000`. Counts, latest-activity sorting and `.find(requestId)` assume complete results. Validate against real PostgREST with more than one page; fetch request details by both profile ID and request ID rather than searching a capped list. The fixture does not enforce this cap. `sales_data()` aggregates all profiles/requests/updates into one JSON response, so it has a separate growth/latency risk even on detail pages.
- **Worker deadline / acknowledgements:** the cron route allows 60 seconds, claims 20 events and processes them serially. Slow provider/database responses may exhaust the invocation; leases are ten minutes. ACK updates check `error` but not affected-row count, so a lost lease can still increment `sent`. Fault-injection tests of `processNotifications` are missing; SQL claiming tests alone do not prove delivery reliability.
- **Direct API abuse:** `sales_command` lacks the direct-RPC rate guard present in `agent_command`. Application origin/CAPTCHA/rate checks do not cover direct Supabase Auth endpoints; independently verify hosted Auth limits and CAPTCHA settings. No hosted bypass was tested or demonstrated.
- **Account phone mismatch:** account input accepts any string up to 50 characters. A nonempty invalid phone hides the request form's phone field, then the SQL call constraint rejects submission with a generic error. Align account validation and the request fallback UI.
- **External boundaries:** genuine OTP delivery, MFA enrolment/refresh, Turnstile hostname validation, email-provider retries/idempotency and actual remote migration state still need isolated integration verification. The fixture issues synthetic staff AAL2, so its passing Sales journey does not prove TOTP.

## Original review evidence

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: 54 tests across five files passed, including real migrations/grants/RLS in PGlite.
- With `FLOW_FIXTURE=1`, `playwright test tests/e2e/public.spec.ts tests/e2e/request-flow.spec.ts`: 12 passed across desktop/mobile. Initial attempts failed before application assertions because the sandbox could not access Chromium; rerunning with browser access passed.
- `npm run build`: passed with installed Next.js 16.4.6. This is a local build, not hosted environment validation.
- `npm audit --omit=dev`: zero reported production vulnerabilities at review time. Development dependencies were excluded; this is not a guarantee of vulnerability absence.
- Additional PGlite probes reproduced CR-02, CR-03, CR-04 and CR-06 with synthetic data and the same role/Auth setup as `tests/integration/database.test.ts`.
- Two targeted Chromium probes reproduced CR-01 and CR-05 against the local fixture. The Sales filter submitted the display label and hid the matching row. Denied storage left Save disabled and raised an unhandled exception. The temporary probes were removed after diagnosis.

Logs were captured once in the local temporary directory. No production writes, migrations or deployments were performed. Existing passing tests do not cover the reproduced edge cases.

## Documentation changes

`README.md` now routes tasks to code and focused checks. `AGENTS.md` records trust boundaries, migration precedence, compatibility/idempotency contracts and test limits without requiring historical reports on every task. `SECURITY.md` corrects OTP length, SQL phone validation, direct-RPC limits and erasure instructions. `DATA_MODEL.md` identifies the current migration chain and history table. Short code comments explain RLS bypass, safe column projections, phone fallback and operation/delivery keys. The original uncommitted AGENTS guidance was preserved.

## Fix verification

- `npm test`: 58 tests passed across five files, including all four new SQL regression cases against the migrated PGlite schema.
- `npm run lint`, `npm run typecheck` and `npm run build`: passed.
- With `FLOW_FIXTURE=1`, the public and request-flow Playwright suites passed all 14 desktop and mobile scenarios, including the filter, conflicting Sales editors and unavailable storage.
- The standalone pgTAP run could not connect to the local Supabase database on port 54322. PGlite covered the migration and the application-role erasure restrictions.
- Database changes are in `supabase/migrations/202612020002_review_fixes.sql`. Apply the migration immediately before rolling out the matching application build. Older Sales tabs must reload to receive a revision.
- The local workflow uses synthetic Auth and PostgreSQL via PGlite. Hosted OTP, MFA, the email provider and the Supabase Auth administration step still require live environment verification. No migration, deployment or erasure was run against a hosted environment.
