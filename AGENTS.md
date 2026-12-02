<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Working on a change

- Start with `git status --short` and a narrow `rg` search for the label, route or symbol. Shared wording lives in `src/config/content.ts` and `src/config/ui.ts`, screens in `src/app`, and feature logic in `src/features`.
- Read the matching component, its relevant callers and the applicable Next.js documentation section. Open historical reports, deployment guides and integration settings only when needed for the task.
- Match verification to the change. For a label, inspect its uses and diff. For a domain rule, run the relevant Vitest file. For a user journey, run the affected browser scenario. Broaden checks for shared behavior, security, releases or explicit acceptance requirements.
- Capture long test output once and report the result. On failure, read the failing assertion and its context first. Inspect screenshots or traces when they answer a specific unresolved question.
- Keep small changes to a short result and verification note. Update reports or deploy when the task calls for it.

## Read only what the task needs

- `README.md` is the entry point and check matrix. `ARCHITECTURE.md` explains boundaries; `DATA_MODEL.md` explains persistence; `SECURITY.md` explains trust and operational limits. Use `CUSTOMIZATION.md` for UI/config locations. Read `DEPLOYMENT.md` only for environment/release work.
- Dated reports (`TEST_REPORT.md`, `REFINEMENT_REPORT.md`, `CODE_REVIEW.md`) are evidence at a point in time, not current test results or required startup reading. For a known issue, search its ID in `CODE_REVIEW.md`.
- SQL is cumulative: search all `supabase/migrations` for the function, then read its latest definition and relevant grants/triggers. Add a migration for fixes; do not silently rewrite an applied migration.
- Before changing Next.js behavior, locate the relevant bundled guide with `rg --files node_modules/next/dist/docs`. Read that section, not the entire docs tree. Do not dump lockfiles, generated output or environment files into context.

## Contracts that prevent repeat investigations

- `src/proxy.ts` refreshes session cookies; it is not the authorization boundary. Private data loaders, HTTP handlers and SQL RPCs must enforce access independently. `database()` uses the user's session; `privilegedDatabase()` bypasses RLS and belongs only in server worker/rate-limit paths.
- Authenticated users can call granted Supabase RPCs directly. Zod and same-origin checks protect the Next.js path only; SQL must also reject invalid/missing fields and stale versions. Agent request reads use `requestColumns` because internal assignment columns are not granted.
- Save Client creates a profile/opportunity/activity, with no immediate email. Send Request snapshots saved preferences and contact data and queues notifications. Request notes/timing changes append immutable history; Sales review uses `agent_update_version`, separate from planning status.
- Keep an operation UUID stable across retries and replace it for a new intent. Profile `version`, request `agent_update_version` and Sales `sales_revision` are separate. New preference defaults are known 50. Legacy missing/`answered=false` values remain unknown. Never rewrite historical request snapshots.
- Email OTP length is in `src/config/auth.ts` and `supabase/config.toml` (eight); staff TOTP remains six. Hosted settings require separate verification. Call-request phone validation uses the stored account fallback in SQL.
- UI labels and status IDs are different contracts. Display labels may change; submitted/select values must remain stable IDs.
- Browser fixture tests use real SQL but simulated Auth/REST and synthetic staff AAL2. They do not verify real OTP delivery, MFA enrolment, Turnstile, PostgREST row limits or external email delivery.

## Verification economy

- Use the focused command in the README matrix first. Run the full suite for cross-cutting/security changes and reviews; do not rerun passing suites after comment-only edits.
- Run browser suites and `next build` sequentially: both use `.next`. Public E2E may reuse an existing server; use the documented fixture command when isolation matters.
- Store long logs outside tracked files; inspect the failing assertion before traces. Distinguish application failures from missing browsers, denied subprocess access and unavailable external services. Record commands, pass/skip counts and unverified boundaries once.
- Comments should explain invariants, compatibility or non-obvious tradeoffs, not restate code. Keep one canonical explanation and link to it instead of copying reports into instructions.
