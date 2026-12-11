# ADR 0001: Supabase Auth and PostgreSQL

- Status: accepted for the initial backend foundation; hosting project not provisioned
- Date: 2026-12-11

## Context

jamii needs phone OTP, group-scoped records, relational financial activity, and authorization that remains enforced when clients change. The current website is a static preview with browser-local data. No deployment account, SMS provider, or credentials were supplied.

## Alternatives

| Option | Fit | Cost and consequence |
| --- | --- | --- |
| Supabase Auth + Postgres RLS | Managed phone OTP and relational data with database-enforced tenant boundaries. | SMS needs a configured provider; production hosting has a monthly cost; vendor-specific auth and RPCs. |
| Custom Node service + managed PostgreSQL | Strong control over session and API behavior. | More code and operational work for OTP, session lifecycle, migrations, and access enforcement. |
| Firestore/Firebase | Managed auth and flexible document reads. | Group finance, vote eligibility, corrections, and audit history require more denormalized cross-document invariants. |

## Decision

Use Supabase Auth with phone OTP and PostgreSQL RLS. Keep group authorization and state transitions in database policies/functions; keep the browser publishable key only. Use the Supabase CLI migration history as the schema source of truth.

## Consequences

- A small team can iterate without running a separate API service initially.
- Every exposed table and RPC must be reviewed for RLS, explicit grants, and safe SECURITY DEFINER behavior.
- SMS delivery fees and provider configuration are separate from database hosting.
- Current Supabase Free projects pause after a week of inactivity and lack automatic backups; a continuously available pilot needs a paid plan. Current listed Pro starting price is USD 25/month before usage. Costs may change; recheck before provisioning.
- The client is not yet connected. Migration must be applied to a disposable local project and security paths verified before a live project is used.

## Evidence and revisit conditions

- [Supabase phone sign-in](https://supabase.com/docs/guides/auth/phone-login) documents OTP and the required SMS provider.
- [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) documents user-scoped policies and warns against exposing service keys.
- [Supabase database function guidance](https://supabase.com/docs/guides/database/functions) recommends an empty search_path for definer functions and explicit execute grants.
- [Supabase pricing](https://supabase.com/pricing) lists current Free and Pro conditions and pricing.

Revisit if Kenya SMS delivery, data-region requirements, account deletion obligations, or the cost of the hosted service fail the pilot's needs.
