# jamii frontend API contract draft

This is a contract for a later shared API, not a live service. The current interface uses `js/services/local-api.js`, which saves fictional preview data in one browser's local storage. Do not use the preview for real member details or financial records.

## Client boundary

- UI rendering belongs in `js/app.js`.
- Replaceable data and operation boundary: `window.JamiiAPI` in `js/services/local-api.js`.
- Fictional, date-relative records: `window.JamiiSeed` in `js/services/mock-data.js`.
- Expected responses use `{ ok: true, data }` or `{ ok: false, error }` semantics. The local service currently returns `{ ok, error? }` for writes and the in-memory state for reads.
- A hosted adapter should preserve these behavior-level operations and return structured validation errors. It must not expose a service key in browser code.

## Authentication and roles

| Operation | Draft endpoint | Required access |
| --- | --- | --- |
| Start phone verification | `POST /v1/auth/phone/otp` | Public, throttled |
| Verify phone code | `POST /v1/auth/phone/verify` | Public, one-time code |
| Get my memberships | `GET /v1/me/memberships` | Signed-in user |
| Select group workspace | `GET /v1/groups/{groupId}` | Active group member |
| Invite preview | `GET /v1/invites/{token}` | Public; group name and current rules only |
| Request membership | `POST /v1/groups/{groupId}/join-requests` | Signed-in applicant; terms and group-rule versions included |
| Review membership | `POST /v1/groups/{groupId}/join-requests/{requestId}/decision` | Chairperson |

Joining request example:

~~~json
{
  "displayName": "Example Member",
  "websiteTermsVersion": "2026-01",
  "groupRulesVersion": 3,
  "acceptedAt": "2026-01-15T12:00:00Z"
}
~~~

The server must bind the request to the verified session, verify the active terms and rules versions, preserve the acceptance evidence, and withhold group data until chairperson approval.

## Group activity

| Operation | Draft endpoint | Notes |
| --- | --- | --- |
| Read group summary | `GET /v1/groups/{groupId}/summary` | Confirmed contribution totals, active loans, upcoming payouts, pending actions; detail filtered by server authorization |
| List/record contributions | `GET/POST /v1/groups/{groupId}/contributions` | Append-only records; writes need an idempotency key |
| Request contribution correction | `POST /v1/groups/{groupId}/contributions/{id}/corrections` | Original contribution remains unchanged |
| Resolve correction | `POST /v1/groups/{groupId}/corrections/{id}/decision` | Chairperson or treasurer |
| Read/create merry-go-round cycle | `GET/POST /v1/groups/{groupId}/cycles` | Server enforces one member per position and one payout per position |
| Schedule/confirm payout record | `POST /v1/groups/{groupId}/payouts` | Record keeping only; does not initiate a transfer |
| Submit/review loan application | `POST /v1/groups/{groupId}/loan-applications`, `POST /v1/groups/{groupId}/loan-applications/{id}/decision` | Decision mode comes from group settings or a passed vote |
| Record repayment | `POST /v1/groups/{groupId}/loans/{id}/repayments` | Append a repayment; server derives outstanding balance and completion status |
| List/create meeting | `GET/POST /v1/groups/{groupId}/meetings` | Attendance references membership IDs; action items have owner, due date, and status |
| Create/cast/close vote | `POST /v1/groups/{groupId}/votes`, `POST /v1/votes/{id}/ballots`, `POST /v1/votes/{id}/close` | Snapshot eligibility, enforce one ballot per eligible member, respect anonymity, deadline, quorum, and approval rule on the server |
| Read/update rules/settings | `GET/PATCH /v1/groups/{groupId}/settings`, `GET/POST /v1/groups/{groupId}/rule-versions` | Group changes need role checks and vote policy where configured |

Example contribution write:

~~~json
{
  "membershipId": "uuid",
  "cycleId": "uuid",
  "kind": "monthly",
  "amount": "5000.00",
  "currency": "KES",
  "paidAt": "2026-01-15T12:00:00Z",
  "externalReference": "optional"
}
~~~

Example loan decision:

~~~json
{
  "decision": "approved",
  "approvalVoteId": "uuid",
  "principal": "10000.00",
  "flatRateBasisPoints": 500,
  "totalDue": "10500.00",
  "schedule": [{"dueOn": "2026-02-15", "amount": "3500.00"}]
}
~~~

The group must agree which flat-rate method and schedule policy apply before this endpoint is implemented. The frontend preview demonstrates flat interest with an explicit total and monthly schedule. A production API must validate the schedule and make repayments append-only.

## Future M-Pesa boundary

No payment provider is implemented. If the group later wants collections, add a server-owned payment-intent flow such as `POST /v1/groups/{groupId}/payment-intents` followed by a verified provider callback. Never accept a browser assertion as proof of payment. Keep manual contribution records distinct from provider-confirmed transactions and reconcile them using provider references.

## Shared request behavior

- Use JSON and ISO 8601 timestamps; use decimal strings for KES amounts on the wire.
- Include an idempotency key on financial writes and a request/correlation ID in error responses.
- Return `401` for absent/invalid sessions, `403` for denied roles, `404` for unavailable group-scoped resources, `409` for stale versions or duplicate state transitions, and `422` for validation errors.
- Return no sensitive loan fields to members outside the borrower and designated official roles.
- Enforce tenant isolation, membership status, role, vote eligibility, and lifecycle transitions server-side even when the interface already filters controls.
