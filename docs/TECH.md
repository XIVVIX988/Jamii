# jamii technical architecture

Status: proposed architecture and initial database migration. No hosted project has been created or configured.

## Scope

jamii starts with Kenyan chamas using a phone-friendly website, English, and KES. The first product scope is group access, contributions, merry-go-round cycles and payouts, loans, meetings, rules, and group votes. Payments stay outside jamii.

## Architecture decision

Use Supabase Auth for phone OTP and managed PostgreSQL for shared group records. Use Postgres Row Level Security (RLS) as the final authorization boundary. Use narrow database functions for group creation, invitation lookup, join approval, and vote casting/closing. The browser must never contain a Supabase secret key.

This keeps a small first release to one hosted database and auth service. Relational data and transactions suit contributions, loans, meetings, memberships, and votes. RLS can enforce group boundaries even if a future client bypasses the current UI. Phone OTP is supported, but still needs a configured SMS provider. Supabase documents phone OTP, provider setup, RLS, and safe function practices in its official guides: [phone sign-in](https://supabase.com/docs/guides/auth/phone-login), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), and [database functions](https://supabase.com/docs/guides/database/functions).

## System boundary

~~~mermaid
flowchart LR
  M[Member phone browser] -->|phone OTP| A[Supabase Auth]
  A -->|signed user session| M
  M -->|publishable key + user session| D[Supabase Data API]
  D --> R[PostgreSQL RLS and RPCs]
  S[Configured SMS provider] -->|OTP delivery| M
  R --> DB[(jamii group records)]
~~~

The publishable key identifies the client; it does not grant data access. Authenticated requests are scoped by RLS. Secret keys are reserved for trusted server-side operations and are not part of this browser application.

## Access rules

| Actor | Allowed access |
| --- | --- |
| Unauthenticated visitor | Resolve a valid group link to the group name and current rules only. No member, finance, meeting, or vote records. |
| Authenticated applicant | Submit and read their own join request after accepting the active website terms and the current group-rule version. No group workspace access while pending. |
| Active member | Read group overview and records allowed by the group's visibility settings; read their own individual loan details. |
| Chairperson | Confirm or reject join requests; manage group setup and group decisions. |
| Treasurer | Record contributions, payouts, and loan activity; view individual loan details. |
| Secretary | Record meetings, attendance, minutes, and assigned actions. |
| Designated loan official | Read individual loan details if the group has granted the role. |

Financial events are append-only. A member disputes a contribution through a separate correction request; the original entry remains in the history. Leaving a group disables access while preserving group history. Physical account deletion and financial-record retention require a documented policy before launch.

## Critical flows

### Join a group

1. An invite token is generated from a cryptographically random value; only its hash is stored.
2. The public lookup function returns the group name and current rules for a valid, non-revoked link.
3. The applicant signs in with a verified phone OTP.
4. The request function stores the accepted website-terms version and group-rule version.
5. Only the chairperson can approve or reject. Approval fails if the applicant accepted an outdated rules version.
6. Active membership is created atomically with approval. RLS exposes group records only after that membership exists.

### Record group activity

An authenticated official writes a financial event within one group. The database checks membership, official role, and group ID. The event is immutable; a separate correction or repayment record captures later changes. Summary views return totals without revealing private loan rows.

### Vote

An authorized official creates a vote and snapshots its eligible active memberships. A member can cast one ballot for one option. Anonymous ballots omit the voter ID; eligibility and participation are stored separately. Results are returned only after the vote closes. A passing rule-change vote creates a new immutable rules version.

## Failure and recovery

| Failure | Behavior |
| --- | --- |
| SMS provider unavailable or rate-limited | Keep the user signed out, show a retryable error, and do not create a membership. Auth provider rate limits and CAPTCHA must be configured before public launch. |
| Invite expired or revoked | Return a generic invalid-link response; do not reveal group records. |
| Terms or rules changed during a join request | Require the applicant to accept the current version before chair approval. |
| RLS denies an operation | Return a permission error; do not retry with an elevated key. |
| Duplicate vote or correction | Unique constraints reject the second action; preserve the first and show a useful message. |
| Migration failure | Apply migrations through Supabase CLI against a disposable local project first; do not edit a live database manually. Use a forward corrective migration for deployed schemas. |

## Operational decisions

- Local development should use Supabase CLI and a disposable local database; this environment has not applied or validated the migration.
- Do not connect a real group or enter real financial data until RLS, join approval, vote privacy, and recovery paths pass isolated database tests.
- Phone OTP requires a separately configured provider and has per-message costs. No provider credentials are present.
- Supabase's current Free plan pauses projects after one week of inactivity and does not include automatic backups. The current Pro plan starts at USD 25/month before usage and any SMS fees. Keep development on Free; choose a paid plan before a live pilot that needs continuous service and backups. [Pricing](https://supabase.com/pricing).
- Region selection, legal retention/deletion rules, SMS provider, and production terms text remain deployment decisions. The database migration does not start a cloud project or incur charges.

## Evidence status

The architecture and migration are proposed, not deployed. No local Supabase stack, database, SMS provider, or browser integration was available in this workspace. The user-facing static preview remains a local-only preview until a project is configured and the client is wired to it.
