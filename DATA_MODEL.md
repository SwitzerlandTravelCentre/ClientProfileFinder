# Data model and migration

Apply `supabase/migrations/` in filename order. The baseline creates the schema, `202612020001_client_flow.sql` adds request history and review, and `202612020002_review_fixes.sql` adds Sales revisions, delivery reconciliation and a DBA erasure path. Read the latest function definition together with inherited grants and triggers. Future fixes belong in additive migrations.

| Table                 | Purpose / ownership                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent_accounts        | One unique Auth identity, authentication email, optional professional contact fields, notification preferences default off, serial client-reference allocator               |
| client_profiles       | Agent-owned UUID, unique reference number per agent, name, notes, answers, generated/custom descriptions, recoverable description history, lifecycle and optimistic version |
| profile_opportunities | Exactly one row per profile, invitation record/version/source, Sales status, assignment and first contact                                                                   |
| requests              | One profile FK, type/method/details, historical snapshots, controlled status, private assignment and profile-scoped idempotency                                             |
| request_updates       | Append-only request changes and notes, owning agent and actor, typed deltas and request-scoped operation key. Erasure requires the database owner procedure.                |
| agent_erasure_holds   | Private Auth identity marker. Stops workspace recreation until the Auth identity is hard-deleted.                                                                             |
| staff_users           | Explicitly administered Auth membership, role and active flag                                                                                                               |
| activities            | Audit/contact/status events; internal or agent-visible visibility, checked against ownership                                                                                |
| notification_events   | Deduplicated durable outbox, logical recipient role, related entities, due time, lease, attempts and provider acknowledgement                                               |
| rate_limits           | Shared atomic rate buckets; keyed by a one-way digest in the HTTP layer                                                                                                     |

Times are UTC `timestamptz`. Stable UUIDs identify records; display names never identify ownership. Ranges such as 3–4 and 5+ are stored as categories, not invented counts. Traveller contact data is not a modelled entity.

## Access and write paths

Agents have SELECT access only to their own account/profiles/requests and visible activity. They do not have direct INSERT/UPDATE/DELETE grants. Request SELECT uses an explicit safe column list; assignment is not granted. Opportunities, outbox and rate buckets are private.

`ensure_agent` derives identity and verified email from Supabase Auth. `agent_command` validates ownership and writes all related records in one transaction. Table checks provide a second validation boundary. `sales_command` verifies active staff/AAL2 and records changes; `sales_data` is the private operational reader.

`queue_event`, `consume_rate` and `claim_notifications` are not executable by public application roles. The service key is limited to server worker/rate operations.

## Snapshots and versioning

Preference values are JSON objects keyed by stable slider IDs. New values include integer `value` (0–100) and boolean `isUnknown`. New forms start at known 50. The additive `202612020001_client_flow.sql` migration maps historical `answered=false` and missing dimensions to unknown while preserving numeric positions; profile config version becomes 2. Request preference snapshots stay byte-for-byte unchanged and the compatibility reader supports both forms. Changing meaning requires a versioned migration, not just relabelling historical data.

Submitted requests keep profile/description snapshots and source profile version. Master edits, renames and archiving do not rewrite those snapshots. Descriptions refreshed explicitly retain the prior text for recovery. Original request submissions and reference numbers are immutable. Current timing/traveller values can change through the owning agent RPC while a request is open. `request_updates` records append-only changes/notes, with an operation key and server-derived author. Review uses `agent_update_version`. Sales status, assignment and note saves use their own `sales_revision` on requests and opportunities. New request contact snapshots retain submitted account data. Older requests explicitly mark contact snapshots unavailable.

## Migration status

Local PGlite tests execute the migration chain with a synthetic Supabase Auth schema and roles. They do not establish hosted migration state. Use `supabase db reset` only on a disposable local database and inspect migration status before applying changes to an explicitly selected remote environment. See [CODE_REVIEW.md](CODE_REVIEW.md) for verification evidence and [SECURITY.md](SECURITY.md) for the database owner erasure procedure.
