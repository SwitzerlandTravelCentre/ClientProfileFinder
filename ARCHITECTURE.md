# Architecture

The application is a modular Next.js App Router monolith. React components present forms; feature services load records; Route Handlers validate input; PostgreSQL functions perform atomic business operations. There is one primary Supabase database. No itinerary AI, booking, payment, messaging or CRM integration is implemented.

## Boundaries

- `src/features/preference-finder`: slider definitions, lightweight controls, deterministic interpretation and versioned drafts.
- `src/features/auth` and `src/lib/auth`: OTP UI, staff TOTP and verified server sessions.
- `src/features/client-profiles`: private workspace, profile editing, lifecycle and descriptions.
- `src/features/requests`: consultation/journey requests, automatic saved-preference snapshots, timing/group changes, notes and readable history.
- `src/features/sales`: staff overview, search, assignment, statuses, notes and access management.
- `src/lib/database`: request-scoped Supabase SSR client and separate privileged worker client.
- `src/lib/notifications` and `src/lib/email`: transactional outbox and provider adapter.
- `src/lib/validation`: server validation contracts.
- `src/styles`, `src/config`, `src/domain/statuses.ts`: shared presentation/content configuration.

## Workflows

Public slider movement changes browser state only. The first interaction emits one anonymous funnel event, not one per change. Seven-day drafts include values, explicit unknown state, intended action and a UUID operation key, but no credentials. Saving records the displayed contact invitation.

OTP verification establishes email ownership. It creates one agent account unless the identity has staff membership. Save resumes from the pending browser draft and opens the saved client; returning Login opens My Clients. New clients start with ten known balanced preferences; the public finder never updates an existing profile.

The `agent_command` RPC locks the agent row before allocating its next readable client reference. Repeated creates with the same key return the existing profile. A new key always creates a new independent profile, even with identical preferences. Client, opportunity and activity rows share a transaction. Saving a client does not create a request or queue an immediate email.

Updates use optimistic profile versions to reject stale editors. Raw answers, generated text, custom text and recoverable prior descriptions remain separate. Only explicit confirmed refresh replaces custom text.

Requests automatically snapshot saved preferences, description, contact information and original submitted values. Submission can rename the same client atomically. A server-generated permanent SIG reference identifies each request. Only timing and traveller count are editable while open; notes are separate append-only entries. Request updates lock the row, compare an optimistic version, deduplicate an operation key, record typed before/after values and queue one Sales notification in the same transaction. No-op saves create no history. Sales acknowledges the inspected update version without changing the planning status.

Sales requests require active membership and AAL2 both on the server and inside PostgreSQL. Internal notes and assignment fields never reach agent readers. The separate Sales RPC returns operational records. Staff management requires an administrator and prevents self-modification.

The outbox worker claims rows with a lease and SKIP LOCKED. It sends minimal email context and secure links, uses provider idempotency keys, acknowledges the current lease, and schedules bounded retries. Client saves queue no emails. New requests and append-only updates have distinct deduplication keys; update events point to their immutable history row for accurate email content. Failed delivery does not roll back the business record.

## Extension path

Introduce `agency_organisations` and `agency_memberships` later, backfill each agent's organisation, then add explicit workspace grants and migrate RLS in stages. Keep profile UUIDs and request relationships stable. Do not derive sharing rights from identical agency name strings.

Appointment, proposal and document modules should reference existing agent/profile/request UUIDs. They are intentionally absent in this MVP.

## Analytics and scale

`src/lib/analytics/index.ts` emits allowlisted `stc:funnel` browser events without personal fields. No external analytics vendor is enabled. Add a consent-approved adapter later. Commercial counts derive from operational records.

Sales currently loads the MVP operational dataset in one authenticated RPC, with activity (500) and notification (200) windows. Before a large rollout, add server-side pagination and indexed aggregates. Core Web Vitals are targets, not claimed measurements.
