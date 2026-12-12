# jamii data model

## Ownership and identifiers

- Supabase Auth owns verified user identities and phone numbers.
- jamii owns profiles, group membership, group rules, and all chama records.
- Group-owned records use UUID IDs and a group_id foreign key.
- Money uses bounded PostgreSQL numeric(14,2) KES amounts. Floating point is not used.
- Timestamps use timestamptz; application input is normalized to UTC.

## Entity map

~~~mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : has
  GROUPS ||--o{ MEMBERSHIPS : contains
  PROFILES ||--o{ MEMBERSHIPS : joins
  GROUPS ||--o{ GROUP_RULE_VERSIONS : publishes
  GROUPS ||--o{ GROUP_INVITES : shares
  GROUPS ||--o{ JOIN_REQUESTS : receives
  GROUPS ||--o{ CONTRIBUTIONS : records
  MEMBERSHIPS ||--o{ CONTRIBUTIONS : contributes
  CONTRIBUTIONS ||--o{ CONTRIBUTION_CORRECTIONS : disputed_by
  GROUPS ||--o{ MERRY_CYCLES : runs
  MERRY_CYCLES ||--o{ CYCLE_POSITIONS : orders
  MERRY_CYCLES ||--o{ PAYOUTS : pays
  GROUPS ||--o{ LOAN_REQUESTS : receives
  LOAN_REQUESTS ||--o| LOANS : may_create
  LOANS ||--o{ LOAN_REPAYMENTS : repaid_by
  GROUPS ||--o{ MEETINGS : records
  MEETINGS ||--o{ MEETING_ATTENDANCE : tracks
  MEETINGS ||--o{ MEETING_ACTIONS : assigns
  GROUPS ||--o{ VOTES : decides
  VOTES ||--o{ VOTE_OPTIONS : offers
  VOTES ||--o{ VOTE_ELIGIBILITY : snapshots
  VOTES ||--o{ VOTE_PARTICIPATION : records
  VOTES ||--o{ VOTE_BALLOTS : counts
  GROUPS ||--o{ AUDIT_EVENTS : audits
~~~

## Core invariants

1. Every active membership is unique per group and user. A pending or rejected join request is not a membership.
2. The group creator becomes the first chairperson in the same transaction that creates the group and first rules version.
3. A public invite lookup returns only the group name and current rule text. Invite tokens are random and stored as hashes.
4. A join request requires a verified account, active invite, active website-terms version, and current group-rule version. Approval is chairperson-only and is atomic with membership creation.
5. Financial writes are append-only. Corrections and repayments are separate records; clients cannot rewrite or delete posted history.
6. Contribution and payout detail visibility follows the group's contribution visibility setting. Loan details are visible to the borrower and configured official roles; group members receive aggregate totals.
7. Loan requests are private to the borrower and designated officials. An approved loan record references the accepted request, principal, agreed total due, and repayment date. jamii records the group's agreed total; it does not assume one interest-calculation method.
8. Meeting records include attendance, minutes, decisions, and assigned actions. Group rules are versioned and immutable.
9. Each vote snapshots its eligible active memberships at creation and allows one participation per eligible member. Anonymous ballots have no voter foreign key; participation is kept separately. Results become visible only after closure.
10. Every protected table has RLS enabled. Helper functions are kept in a non-exposed schema, use a pinned empty search_path, and have explicit execute grants.

## Query and index paths

- Workspace: active memberships by user_id, then group records by group_id and descending created_at.
- Join management: pending requests by group_id, status, and requested_at.
- Contributions and payouts: group timeline by group_id and paid_at descending; member history by membership_id and paid_at descending.
- Loans: borrower/official detail by group_id, borrower_membership_id, and created_at descending; repayments by loan_id and paid_at descending.
- Meetings: group schedule by group_id and starts_at descending; attendance by meeting_id and membership_id.
- Votes: open votes by group_id, status, and closes_at; eligibility and participation each unique by vote_id and membership_id.

No partitioning or aggregate table is proposed for the first release. Summary queries can aggregate the expected small group records under RLS. Measure query plans before denormalizing.

## Retention and migration

Member departure changes membership status to left; it does not cascade-delete finance or meeting history. The initial schema prevents deletion of referenced memberships. Account deletion, phone-number retention, and legal financial-record retention need a product policy and migration plan before launch.

Migrations are forward-only and repeatable through Supabase CLI history. Validate on a disposable local database, seed two isolated groups and several roles, then exercise allowed and denied RLS paths before applying to a hosted project.
