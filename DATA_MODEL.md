# Data model and migration

`supabase/migrations/202612010001_core.sql` is the reproducible baseline. It creates relational tables, indexes, checks, RLS, explicit grants and transactional RPCs.

| Table                 | Purpose / ownership                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent_accounts        | One unique Auth identity, authentication email, optional professional contact fields, notification preferences default off, serial client-reference allocator               |
| client_profiles       | Agent-owned UUID, unique reference number per agent, name, notes, answers, generated/custom descriptions, recoverable description history, lifecycle and optimistic version |
| profile_opportunities | Exactly one row per profile, invitation record/version/source, Sales status, assignment and first contact                                                                   |
| requests              | One profile FK, type/method/details, historical snapshots, controlled status, private assignment and profile-scoped idempotency                                             |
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

Submitted requests keep profile/description snapshots and source profile version. Master edits, renames and archiving do not rewrite those snapshots. Descriptions refreshed explicitly retain the prior text for recovery. Original request submissions and reference numbers are immutable. Current timing/traveller values can change through the owning agent RPC while a request is open. `request_updates` records append-only changes/notes, with an operation key and server-derived author. Review flags/version/timestamps are separate from the Sales planning status. New request contact snapshots retain submitted account data; old requests explicitly mark contact snapshots unavailable instead of inventing historical contact details.

## Migration status

The baseline is tested through PGlite with synthetic Supabase Auth schema and roles. No remote Supabase project is provisioned or migrated by this work. Apply and verify through `supabase db reset` locally and `supabase db push` against the authorised target environment before release.
