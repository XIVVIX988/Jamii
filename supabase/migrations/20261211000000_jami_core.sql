-- Jami initial multi-tenant schema.
-- Apply only to a disposable local Supabase database until RLS is reviewed and tested.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

create type public.group_role as enum ('chairperson', 'secretary', 'treasurer', 'member');
create type public.membership_status as enum ('active', 'left', 'suspended');
create type public.join_request_status as enum ('pending', 'approved', 'rejected');
create type public.loan_approval_mode as enum ('officer_decision', 'group_vote');
create type public.vote_visibility as enum ('named', 'anonymous');
create type public.vote_status as enum ('open', 'passed', 'failed');
create type public.vote_proposal_type as enum ('decision', 'rule_change', 'loan_request', 'officer_change');

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 100),
  currency text not null default 'KES' check (currency = 'KES'),
  language text not null default 'en' check (language = 'en'),
  contribution_visibility text not null default 'all_members'
    check (contribution_visibility in ('all_members', 'self_and_officers')),
  loan_approval_mode public.loan_approval_mode not null default 'officer_decision',
  loan_detail_officer_roles public.group_role[] not null
    default array['chairperson', 'treasurer']::public.group_role[],
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role public.group_role not null default 'member',
  status public.membership_status not null default 'active',
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (group_id, user_id),
  check ((status = 'left') = (left_at is not null))
);
create index memberships_user_active_idx on public.memberships (user_id, group_id) where status = 'active';
create index memberships_group_active_idx on public.memberships (group_id, role, user_id) where status = 'active';

create table public.website_terms_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  body text not null,
  active boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check ((active and published_at is not null) or not active)
);
create unique index one_active_website_terms on public.website_terms_versions (active) where active;

create table public.group_rule_versions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  rules jsonb not null check (jsonb_typeof(rules) = 'array'),
  is_current boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  approved_by_vote_id uuid,
  created_at timestamptz not null default now(),
  unique (group_id, version_number)
);
create unique index one_current_rule_version_per_group
  on public.group_rule_versions (group_id) where is_current;

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  token_hash bytea not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index group_invites_active_idx on public.group_invites (group_id, expires_at) where revoked_at is null;

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  applicant_id uuid not null references auth.users(id) on delete restrict,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  website_terms_version_id uuid not null references public.website_terms_versions(id) on delete restrict,
  group_rule_version_id uuid not null references public.group_rule_versions(id) on delete restrict,
  accepted_at timestamptz not null,
  status public.join_request_status not null default 'pending',
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending' and reviewed_by is null and reviewed_at is null)
      or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null))
);
create unique index one_pending_join_request_per_user_group
  on public.join_requests (group_id, applicant_id) where status = 'pending';
create index join_requests_group_pending_idx
  on public.join_requests (group_id, created_at desc) where status = 'pending';
create index join_requests_applicant_idx on public.join_requests (applicant_id, created_at desc);

create table public.merry_cycles (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 100),
  contribution_amount numeric(14,2) not null check (contribution_amount between 0.01 and 999999999999.99),
  cadence text not null check (cadence in ('weekly', 'biweekly', 'monthly', 'custom')),
  starts_on date not null,
  rules jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index merry_cycles_group_idx on public.merry_cycles (group_id, starts_on desc);

create table public.cycle_positions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.merry_cycles(id) on delete restrict,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  payout_position integer not null check (payout_position > 0),
  unique (cycle_id, membership_id),
  unique (cycle_id, payout_position)
);

create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  cycle_id uuid references public.merry_cycles(id) on delete restrict,
  kind text not null check (kind in ('monthly', 'merry_go_round', 'other')),
  amount numeric(14,2) not null check (amount between 0.01 and 999999999999.99),
  paid_at timestamptz not null,
  external_reference text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index contributions_group_time_idx on public.contributions (group_id, paid_at desc);
create index contributions_member_time_idx on public.contributions (membership_id, paid_at desc);

create table public.contribution_corrections (
  id uuid primary key default gen_random_uuid(),
  contribution_id uuid not null references public.contributions(id) on delete restrict,
  requested_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check (length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'resolved', 'rejected')),
  resolution text,
  resolved_by uuid references auth.users(id) on delete restrict,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending' and resolved_by is null and resolved_at is null)
      or (status <> 'pending' and resolved_by is not null and resolved_at is not null))
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  cycle_id uuid not null references public.merry_cycles(id) on delete restrict,
  recipient_membership_id uuid not null references public.memberships(id) on delete restrict,
  amount numeric(14,2) not null check (amount between 0.01 and 999999999999.99),
  paid_at timestamptz not null,
  external_reference text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (cycle_id, recipient_membership_id)
);
create index payouts_group_time_idx on public.payouts (group_id, paid_at desc);

create table public.loan_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  borrower_membership_id uuid not null references public.memberships(id) on delete restrict,
  requested_amount numeric(14,2) not null check (requested_amount between 0.01 and 999999999999.99),
  reason_private text not null check (length(trim(reason_private)) between 3 and 1000),
  preferred_repayment_on date,
  created_at timestamptz not null default now()
);
create index loan_requests_group_time_idx on public.loan_requests (group_id, created_at desc);
create index loan_requests_borrower_time_idx on public.loan_requests (borrower_membership_id, created_at desc);

create table public.loan_request_decisions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.loan_requests(id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected')),
  decided_by uuid not null references auth.users(id) on delete restrict,
  decision_vote_id uuid,
  note text,
  created_at timestamptz not null default now()
);

create table public.loan_records (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  request_id uuid not null unique references public.loan_requests(id) on delete restrict,
  borrower_membership_id uuid not null references public.memberships(id) on delete restrict,
  principal numeric(14,2) not null check (principal between 0.01 and 999999999999.99),
  total_due numeric(14,2) not null check (total_due between principal and 999999999999.99),
  repayment_due_on date not null,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index loan_records_borrower_time_idx on public.loan_records (borrower_membership_id, created_at desc);

create table public.loan_repayments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  loan_id uuid not null references public.loan_records(id) on delete restrict,
  amount numeric(14,2) not null check (amount between 0.01 and 999999999999.99),
  paid_at timestamptz not null,
  external_reference text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index loan_repayments_loan_time_idx on public.loan_repayments (loan_id, paid_at desc);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 120),
  starts_at timestamptz not null,
  venue text,
  minutes text not null default '',
  decisions text not null default '',
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index meetings_group_time_idx on public.meetings (group_id, starts_at desc);

create table public.meeting_attendance (
  meeting_id uuid not null references public.meetings(id) on delete restrict,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  attendance_status text not null check (attendance_status in ('present', 'absent', 'excused')),
  primary key (meeting_id, membership_id)
);

create table public.meeting_actions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  meeting_id uuid not null references public.meetings(id) on delete restrict,
  assigned_to uuid references public.memberships(id) on delete restrict,
  description text not null check (length(trim(description)) between 1 and 500),
  due_on date,
  completed_at timestamptz,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index meeting_actions_group_due_idx on public.meeting_actions (group_id, due_on);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  question text not null check (length(trim(question)) between 3 and 500),
  visibility public.vote_visibility not null,
  proposal_type public.vote_proposal_type not null default 'decision',
  proposal jsonb not null default '{}'::jsonb,
  quorum_percent smallint not null check (quorum_percent between 1 and 100),
  approval_percent smallint not null check (approval_percent between 1 and 100),
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  status public.vote_status not null default 'open',
  created_by uuid not null references auth.users(id) on delete restrict,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  check (closes_at > opens_at),
  check ((status = 'open' and closed_at is null) or (status <> 'open' and closed_at is not null))
);
create index votes_group_open_idx on public.votes (group_id, closes_at) where status = 'open';

create table public.vote_options (
  id uuid primary key default gen_random_uuid(),
  vote_id uuid not null references public.votes(id) on delete restrict,
  label text not null check (length(trim(label)) between 1 and 100),
  option_order smallint not null check (option_order > 0),
  unique (vote_id, option_order),
  unique (vote_id, id)
);

create table public.vote_eligibility (
  vote_id uuid not null references public.votes(id) on delete restrict,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  primary key (vote_id, membership_id)
);

create table public.vote_participation (
  vote_id uuid not null references public.votes(id) on delete restrict,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  cast_at timestamptz not null default now(),
  primary key (vote_id, membership_id)
);

create table public.vote_ballots (
  id uuid primary key default gen_random_uuid(),
  vote_id uuid not null references public.votes(id) on delete restrict,
  option_id uuid not null,
  is_anonymous boolean not null,
  membership_id uuid references public.memberships(id) on delete restrict,
  cast_at timestamptz not null default now(),
  foreign key (vote_id, option_id) references public.vote_options(vote_id, id) on delete restrict,
  check ((is_anonymous and membership_id is null) or (not is_anonymous and membership_id is not null))
);
create unique index one_named_ballot_per_member on public.vote_ballots (vote_id, membership_id) where membership_id is not null;
create index vote_ballots_vote_option_idx on public.vote_ballots (vote_id, option_id);

create table public.audit_events (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);
create index audit_events_group_time_idx on public.audit_events (group_id, created_at desc);

create function private.is_active_member(p_group_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.group_id = p_group_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create function private.has_group_role(p_group_id uuid, p_roles public.group_role[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.group_id = p_group_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

create function private.can_view_profile(p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_user_id = (select auth.uid()) or exists (
    select 1 from public.memberships mine
    join public.memberships theirs on theirs.group_id = mine.group_id
    where mine.user_id = (select auth.uid()) and mine.status = 'active'
      and theirs.user_id = p_user_id and theirs.status = 'active'
  );
$$;

create function private.can_view_contribution(p_group_id uuid, p_membership_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships owner
    join public.groups g on g.id = owner.group_id
    where owner.id = p_membership_id and owner.group_id = p_group_id
      and (
        owner.user_id = (select auth.uid())
        or private.has_group_role(p_group_id, array['chairperson','treasurer']::public.group_role[])
        or (owner.status = 'active' and g.contribution_visibility = 'all_members'
            and private.is_active_member(p_group_id))
      )
  );
$$;

create function private.can_view_loan(p_group_id uuid, p_membership_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships owner
    join public.groups g on g.id = owner.group_id
    where owner.id = p_membership_id and owner.group_id = p_group_id
      and (
        owner.user_id = (select auth.uid())
        or (owner.status = 'active' and private.is_active_member(p_group_id)
            and exists (
              select 1 from public.memberships officer
              where officer.group_id = p_group_id and officer.user_id = (select auth.uid())
                and officer.status = 'active' and officer.role = any(g.loan_detail_officer_roles)
            ))
      )
  );
$$;

create function public.create_group(p_name text, p_display_name text, p_rules jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group_id uuid;
begin
  if v_user is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100 then raise exception 'group name must be 2 to 100 characters'; end if;
  if p_display_name is null or length(trim(p_display_name)) not between 1 and 80 then raise exception 'display name is required'; end if;
  if p_rules is null or jsonb_typeof(p_rules) <> 'array' or jsonb_array_length(p_rules) = 0 then
    raise exception 'at least one group rule is required';
  end if;
  insert into public.groups (name, created_by) values (trim(p_name), v_user) returning id into v_group_id;
  insert into public.profiles (user_id, display_name) values (v_user, trim(p_display_name))
    on conflict (user_id) do update set display_name = excluded.display_name, updated_at = now();
  insert into public.memberships (group_id, user_id, role) values (v_group_id, v_user, 'chairperson');
  insert into public.group_rule_versions (group_id, version_number, rules, created_by)
    values (v_group_id, 1, p_rules, v_user);
  return v_group_id;
end;
$$;

create function public.create_group_invite(p_group_id uuid, p_expires_at timestamptz default null)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_expiry timestamptz := coalesce(p_expires_at, now() + interval '30 days');
begin
  if not private.has_group_role(p_group_id, array['chairperson']::public.group_role[]) then
    raise exception 'chairperson access required' using errcode = '42501';
  end if;
  if v_expiry <= now() or v_expiry > now() + interval '90 days' then raise exception 'invite expiry must be within 90 days'; end if;
  insert into public.group_invites (group_id, token_hash, created_by, expires_at)
    values (p_group_id, extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), (select auth.uid()), v_expiry);
  return v_token;
end;
$$;

create function public.lookup_group_invite(p_token text)
returns table (group_name text, group_rules jsonb, invite_expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select g.name, rv.rules, i.expires_at
  from public.group_invites i
  join public.groups g on g.id = i.group_id
  join public.group_rule_versions rv on rv.group_id = g.id and rv.is_current
  where i.token_hash = extensions.digest(convert_to(p_token, 'UTF8'), 'sha256')
    and i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
  limit 1;
$$;

create function public.request_group_join(p_token text, p_display_name text, p_terms_version_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group_id uuid;
  v_rule_version_id uuid;
  v_request_id uuid;
begin
  if v_user is null then raise exception 'verified sign-in required' using errcode = '28000'; end if;
  if p_display_name is null or length(trim(p_display_name)) not between 1 and 80 then raise exception 'display name is required'; end if;
  if not exists (select 1 from public.website_terms_versions t where t.id = p_terms_version_id and t.active) then
    raise exception 'current website terms must be accepted';
  end if;
  select i.group_id, rv.id into v_group_id, v_rule_version_id
  from public.group_invites i
  join public.group_rule_versions rv on rv.group_id = i.group_id and rv.is_current
  where i.token_hash = extensions.digest(convert_to(p_token, 'UTF8'), 'sha256')
    and i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
  limit 1;
  if v_group_id is null then raise exception 'invite is invalid or expired'; end if;
  if exists (select 1 from public.memberships m where m.group_id = v_group_id and m.user_id = v_user and m.status = 'active') then
    raise exception 'already a group member';
  end if;
  insert into public.profiles (user_id, display_name)
    values (v_user, trim(p_display_name))
    on conflict (user_id) do update set display_name = excluded.display_name, updated_at = now();
  insert into public.join_requests (group_id, applicant_id, display_name, website_terms_version_id, group_rule_version_id, accepted_at)
    values (v_group_id, v_user, trim(p_display_name), p_terms_version_id, v_rule_version_id, now())
    returning id into v_request_id;
  return v_request_id;
end;
$$;

create function public.review_join_request(p_request_id uuid, p_approve boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.join_requests%rowtype;
  v_current_rule_id uuid;
  v_user uuid := (select auth.uid());
begin
  select * into v_request from public.join_requests where id = p_request_id for update;
  if not found then raise exception 'join request not found'; end if;
  if not private.has_group_role(v_request.group_id, array['chairperson']::public.group_role[]) then
    raise exception 'chairperson access required' using errcode = '42501';
  end if;
  if v_request.status <> 'pending' then raise exception 'join request already reviewed'; end if;
  if p_approve then
    select id into v_current_rule_id from public.group_rule_versions
      where group_id = v_request.group_id and is_current;
    if v_current_rule_id is distinct from v_request.group_rule_version_id then
      raise exception 'applicant must accept the current group rules before approval';
    end if;
    update public.memberships
      set role = 'member', status = 'active', joined_at = now(), left_at = null
      where group_id = v_request.group_id and user_id = v_request.applicant_id and status = 'left';
    if not found then
      insert into public.memberships (group_id, user_id, role) values (v_request.group_id, v_request.applicant_id, 'member');
    end if;
  end if;
  update public.join_requests
    set status = case when p_approve then 'approved'::public.join_request_status else 'rejected'::public.join_request_status end,
        reviewed_by = v_user, reviewed_at = now()
    where id = p_request_id;
end;
$$;

create function public.create_vote(
  p_group_id uuid,
  p_question text,
  p_options text[],
  p_visibility public.vote_visibility,
  p_closes_at timestamptz,
  p_quorum_percent smallint,
  p_approval_percent smallint,
  p_eligible_membership_ids uuid[] default null,
  p_proposal_type public.vote_proposal_type default 'decision',
  p_proposal jsonb default '{}'::jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_vote_id uuid;
  v_option text;
  v_membership uuid;
  v_option_order smallint := 0;
begin
  if not private.has_group_role(p_group_id, array['chairperson','secretary']::public.group_role[]) then
    raise exception 'officer access required' using errcode = '42501';
  end if;
  if p_question is null or length(trim(p_question)) not between 3 and 500 then raise exception 'question must be 3 to 500 characters'; end if;
  if p_options is null or cardinality(p_options) not between 2 and 8 then raise exception 'a vote needs 2 to 8 options'; end if;
  if p_closes_at <= now() or p_closes_at > now() + interval '30 days' then raise exception 'vote close must be within 30 days'; end if;
  if p_quorum_percent not between 1 and 100 or p_approval_percent not between 1 and 100 then raise exception 'vote thresholds must be percentages from 1 to 100'; end if;
  if p_proposal_type = 'rule_change' and jsonb_typeof(p_proposal) <> 'array' then
    raise exception 'rule-change proposal must be a rules array';
  end if;
  insert into public.votes (group_id, question, visibility, proposal_type, proposal, quorum_percent, approval_percent, closes_at, created_by)
    values (p_group_id, trim(p_question), p_visibility, p_proposal_type, p_proposal, p_quorum_percent, p_approval_percent, p_closes_at, (select auth.uid()))
    returning id into v_vote_id;
  foreach v_option in array p_options loop
    v_option_order := v_option_order + 1;
    if length(trim(v_option)) not between 1 and 100 then raise exception 'vote option must be 1 to 100 characters'; end if;
    insert into public.vote_options (vote_id, label, option_order) values (v_vote_id, trim(v_option), v_option_order);
  end loop;
  if p_eligible_membership_ids is null then
    insert into public.vote_eligibility (vote_id, membership_id)
      select v_vote_id, m.id from public.memberships m
      where m.group_id = p_group_id and m.status = 'active';
  else
    foreach v_membership in array p_eligible_membership_ids loop
      if not exists (select 1 from public.memberships m where m.id = v_membership and m.group_id = p_group_id and m.status = 'active') then
        raise exception 'eligible member is not active in this group';
      end if;
      insert into public.vote_eligibility (vote_id, membership_id) values (v_vote_id, v_membership);
    end loop;
  end if;
  if not exists (select 1 from public.vote_eligibility e where e.vote_id = v_vote_id) then raise exception 'vote needs eligible members'; end if;
  return v_vote_id;
end;
$$;

create function public.cast_vote(p_vote_id uuid, p_option_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_vote public.votes%rowtype;
  v_membership_id uuid;
begin
  select * into v_vote from public.votes where id = p_vote_id;
  if not found or v_vote.status <> 'open' or v_vote.closes_at <= now() then raise exception 'vote is closed'; end if;
  select m.id into v_membership_id
    from public.memberships m
    join public.vote_eligibility e on e.membership_id = m.id and e.vote_id = p_vote_id
    where m.group_id = v_vote.group_id and m.user_id = (select auth.uid()) and m.status = 'active';
  if v_membership_id is null then raise exception 'not eligible to vote' using errcode = '42501'; end if;
  if not exists (select 1 from public.vote_options o where o.vote_id = p_vote_id and o.id = p_option_id) then
    raise exception 'option does not belong to this vote';
  end if;
  insert into public.vote_participation (vote_id, membership_id) values (p_vote_id, v_membership_id);
  insert into public.vote_ballots (vote_id, option_id, is_anonymous, membership_id)
    values (p_vote_id, p_option_id, v_vote.visibility = 'anonymous',
      case when v_vote.visibility = 'named' then v_membership_id else null end);
end;
$$;

create function public.close_vote(p_vote_id uuid)
returns public.vote_status
language plpgsql security definer
set search_path = ''
as $$
declare
  v_vote public.votes%rowtype;
  v_eligible integer;
  v_participating integer;
  v_approve integer;
  v_status public.vote_status;
  v_version integer;
begin
  select * into v_vote from public.votes where id = p_vote_id for update;
  if not found or v_vote.status <> 'open' then raise exception 'open vote not found'; end if;
  if not private.has_group_role(v_vote.group_id, array['chairperson']::public.group_role[]) then
    raise exception 'chairperson access required' using errcode = '42501';
  end if;
  if now() < v_vote.closes_at then raise exception 'vote cannot close before its closing time'; end if;
  select count(*) into v_eligible from public.vote_eligibility where vote_id = p_vote_id;
  select count(*) into v_participating from public.vote_participation where vote_id = p_vote_id;
  select count(*) into v_approve from public.vote_ballots b
    join public.vote_options o on o.id = b.option_id
    where b.vote_id = p_vote_id and o.option_order = 1;
  if v_eligible > 0
     and v_participating::numeric * 100 / v_eligible >= v_vote.quorum_percent
     and v_participating > 0
     and v_approve::numeric * 100 / v_participating >= v_vote.approval_percent then
    v_status := 'passed';
  else
    v_status := 'failed';
  end if;
  update public.votes set status = v_status, closed_at = now() where id = p_vote_id;
  if v_status = 'passed' and v_vote.proposal_type = 'rule_change' then
    perform 1 from public.groups where id = v_vote.group_id for update;
    select coalesce(max(version_number), 0) + 1 into v_version
      from public.group_rule_versions where group_id = v_vote.group_id;
    update public.group_rule_versions set is_current = false where group_id = v_vote.group_id and is_current;
    insert into public.group_rule_versions (group_id, version_number, rules, is_current, created_by, approved_by_vote_id)
      values (v_vote.group_id, v_version, v_vote.proposal, true, v_vote.created_by, p_vote_id);
  end if;
  return v_status;
end;
$$;

create function public.vote_results(p_vote_id uuid)
returns table (option_id uuid, label text, votes bigint)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_status public.vote_status;
begin
  select group_id, status into v_group_id, v_status from public.votes where id = p_vote_id;
  if v_group_id is null or not private.is_active_member(v_group_id) then raise exception 'group access required' using errcode = '42501'; end if;
  if v_status = 'open' then raise exception 'results are available after the vote closes'; end if;
  return query
    select o.id, o.label, count(b.id)
    from public.vote_options o
    left join public.vote_ballots b on b.vote_id = o.vote_id and b.option_id = o.id
    where o.vote_id = p_vote_id
    group by o.id, o.label, o.option_order
    order by o.option_order;
end;
$$;

create function public.decide_loan_request(
  p_request_id uuid,
  p_approve boolean,
  p_total_due numeric default null,
  p_repayment_due_on date default null,
  p_vote_id uuid default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_request public.loan_requests%rowtype;
  v_mode public.loan_approval_mode;
  v_decision_id uuid;
  v_loan_id uuid;
  v_user uuid := (select auth.uid());
begin
  select * into v_request from public.loan_requests where id = p_request_id for update;
  if not found then raise exception 'loan request not found'; end if;
  if exists (select 1 from public.loan_request_decisions d where d.request_id = p_request_id) then
    raise exception 'loan request already decided';
  end if;
  select loan_approval_mode into v_mode from public.groups where id = v_request.group_id;
  if v_mode = 'officer_decision' then
    if not private.has_group_role(v_request.group_id, array['chairperson','treasurer']::public.group_role[]) then
      raise exception 'financial officer access required' using errcode = '42501';
    end if;
    if p_vote_id is not null then raise exception 'vote not required for this group approval mode'; end if;
  else
    if not private.has_group_role(v_request.group_id, array['chairperson']::public.group_role[]) then
      raise exception 'chairperson access required' using errcode = '42501';
    end if;
    if p_vote_id is null or not exists (
      select 1 from public.votes v where v.id = p_vote_id and v.group_id = v_request.group_id
        and v.status = 'passed' and v.proposal_type = 'loan_request'
        and v.proposal ->> 'request_id' = p_request_id::text
    ) then raise exception 'a passing vote for this request is required'; end if;
  end if;
  if p_approve and (p_total_due is null or p_total_due < v_request.requested_amount or p_total_due > 999999999999.99 or p_repayment_due_on is null) then
    raise exception 'approved loan needs valid terms and a repayment date';
  end if;
  insert into public.loan_request_decisions (request_id, decision, decided_by, decision_vote_id)
    values (p_request_id, case when p_approve then 'approved' else 'rejected' end, v_user, p_vote_id)
    returning id into v_decision_id;
  if p_approve then
    insert into public.loan_records (group_id, request_id, borrower_membership_id, principal, total_due, repayment_due_on, recorded_by)
      values (v_request.group_id, v_request.id, v_request.borrower_membership_id, v_request.requested_amount, p_total_due, p_repayment_due_on, v_user)
      returning id into v_loan_id;
    return v_decision_id;
  end if;
  return v_decision_id;
end;
$$;

create function public.record_loan_repayment(
  p_loan_id uuid,
  p_amount numeric,
  p_paid_at timestamptz,
  p_external_reference text default null
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_loan public.loan_records%rowtype;
  v_repaid numeric(14,2);
  v_repayment_id uuid;
begin
  select * into v_loan from public.loan_records where id = p_loan_id for update;
  if not found then raise exception 'loan not found'; end if;
  if not private.has_group_role(v_loan.group_id, array['chairperson','treasurer']::public.group_role[]) then
    raise exception 'financial officer access required' using errcode = '42501';
  end if;
  select coalesce(sum(amount), 0) into v_repaid from public.loan_repayments where loan_id = p_loan_id;
  if p_amount is null or p_amount < 0.01 or p_amount > 999999999999.99 or v_repaid + p_amount > v_loan.total_due then
    raise exception 'repayment exceeds the recorded total due';
  end if;
  insert into public.loan_repayments (group_id, loan_id, amount, paid_at, external_reference, recorded_by)
    values (v_loan.group_id, p_loan_id, p_amount, p_paid_at, p_external_reference, (select auth.uid()))
    returning id into v_repayment_id;
  return v_repayment_id;
end;
$$;

create function public.group_financial_summary(p_group_id uuid)
returns table (contributions_total numeric, payouts_total numeric, loan_principal_outstanding numeric)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.is_active_member(p_group_id) then raise exception 'group access required' using errcode = '42501'; end if;
  return query
    select
      coalesce((select sum(c.amount) from public.contributions c where c.group_id = p_group_id), 0),
      coalesce((select sum(p.amount) from public.payouts p where p.group_id = p_group_id), 0),
      coalesce((
        select sum(l.total_due - coalesce(r.repaid, 0))
        from public.loan_records l
        left join (
          select rp.loan_id, sum(rp.amount) as repaid
          from public.loan_repayments rp where rp.group_id = p_group_id group by rp.loan_id
        ) r on r.loan_id = l.id
        where l.group_id = p_group_id
      ), 0);
end;
$$;

create function private.log_group_event()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_entity_id uuid;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_group_id := coalesce((to_jsonb(old) ->> 'group_id')::uuid, (to_jsonb(old) ->> 'id')::uuid);
    v_entity_id := (to_jsonb(old) ->> 'id')::uuid;
    v_action := 'delete';
  else
    v_group_id := coalesce((to_jsonb(new) ->> 'group_id')::uuid, (to_jsonb(new) ->> 'id')::uuid);
    v_entity_id := (to_jsonb(new) ->> 'id')::uuid;
    v_action := lower(tg_op);
  end if;
  if v_group_id is not null then
    insert into public.audit_events (group_id, actor_id, action, entity_type, entity_id)
      values (v_group_id, (select auth.uid()), v_action, tg_table_name, v_entity_id);
  end if;
  return new;
end;
$$;

create trigger audit_contributions after insert on public.contributions for each row execute function private.log_group_event();
create trigger audit_payouts after insert on public.payouts for each row execute function private.log_group_event();
create trigger audit_loan_requests after insert on public.loan_requests for each row execute function private.log_group_event();
create trigger audit_loan_records after insert on public.loan_records for each row execute function private.log_group_event();
create trigger audit_loan_repayments after insert on public.loan_repayments for each row execute function private.log_group_event();
create trigger audit_meetings after insert on public.meetings for each row execute function private.log_group_event();
create trigger audit_votes after insert or update on public.votes for each row execute function private.log_group_event();
create trigger audit_rule_versions after insert on public.group_rule_versions for each row execute function private.log_group_event();
create trigger audit_group_updates after update on public.groups for each row execute function private.log_group_event();
create trigger audit_join_review after update on public.join_requests for each row execute function private.log_group_event();

alter table public.group_rule_versions
  add constraint group_rule_approved_vote_fk foreign key (approved_by_vote_id) references public.votes(id) on delete restrict;
alter table public.loan_request_decisions
  add constraint loan_decision_vote_fk foreign key (decision_vote_id) references public.votes(id) on delete restrict;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.memberships enable row level security;
alter table public.website_terms_versions enable row level security;
alter table public.group_rule_versions enable row level security;
alter table public.group_invites enable row level security;
alter table public.join_requests enable row level security;
alter table public.merry_cycles enable row level security;
alter table public.cycle_positions enable row level security;
alter table public.contributions enable row level security;
alter table public.contribution_corrections enable row level security;
alter table public.payouts enable row level security;
alter table public.loan_requests enable row level security;
alter table public.loan_request_decisions enable row level security;
alter table public.loan_records enable row level security;
alter table public.loan_repayments enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_attendance enable row level security;
alter table public.meeting_actions enable row level security;
alter table public.votes enable row level security;
alter table public.vote_options enable row level security;
alter table public.vote_eligibility enable row level security;
alter table public.vote_participation enable row level security;
alter table public.vote_ballots enable row level security;
alter table public.audit_events enable row level security;

create policy profiles_read_shared on public.profiles for select to authenticated using (private.can_view_profile(user_id));
create policy profiles_update_self on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy groups_read_member on public.groups for select to authenticated using (private.is_active_member(id));
create policy groups_update_chair on public.groups for update to authenticated
  using (private.has_group_role(id, array['chairperson']::public.group_role[]))
  with check (private.has_group_role(id, array['chairperson']::public.group_role[]));
create policy memberships_read_group on public.memberships for select to authenticated
  using (private.is_active_member(group_id) or user_id = (select auth.uid()));
create policy terms_read_active on public.website_terms_versions for select to anon, authenticated using (active);
create policy rules_read_member on public.group_rule_versions for select to authenticated using (private.is_active_member(group_id));
create policy invites_read_chair on public.group_invites for select to authenticated using (private.has_group_role(group_id, array['chairperson']::public.group_role[]));
create policy join_requests_read_own_or_chair on public.join_requests for select to authenticated
  using (applicant_id = (select auth.uid()) or private.has_group_role(group_id, array['chairperson']::public.group_role[]));
create policy cycles_read_member on public.merry_cycles for select to authenticated using (private.is_active_member(group_id));
create policy cycles_insert_officer on public.merry_cycles for insert to authenticated
  with check (private.has_group_role(group_id, array['chairperson','treasurer']::public.group_role[]) and created_by = (select auth.uid()));
create policy cycle_positions_read_member on public.cycle_positions for select to authenticated
  using (exists (select 1 from public.merry_cycles c where c.id = cycle_id and private.is_active_member(c.group_id)));
create policy cycle_positions_insert_officer on public.cycle_positions for insert to authenticated
  with check (exists (
    select 1 from public.merry_cycles c join public.memberships m on m.id = membership_id
    where c.id = cycle_positions.cycle_id and m.group_id = c.group_id
      and private.has_group_role(c.group_id, array['chairperson','treasurer']::public.group_role[])
  ));
create policy contributions_read_visibility on public.contributions for select to authenticated using (private.can_view_contribution(group_id, membership_id));
create policy contributions_insert_officer on public.contributions for insert to authenticated
  with check (
    private.has_group_role(group_id, array['chairperson','treasurer']::public.group_role[])
    and recorded_by = (select auth.uid())
    and exists (select 1 from public.memberships m where m.id = contributions.membership_id and m.group_id = contributions.group_id and m.status = 'active')
  );
create policy corrections_read_owner_or_officer on public.contribution_corrections for select to authenticated
  using (requested_by = (select auth.uid()) or exists (
    select 1 from public.contributions c where c.id = contribution_id
      and private.has_group_role(c.group_id, array['chairperson','treasurer']::public.group_role[])
  ));
create policy corrections_insert_self on public.contribution_corrections for insert to authenticated
  with check (requested_by = (select auth.uid()) and status = 'pending' and resolved_by is null and resolved_at is null and exists (
    select 1 from public.contributions c join public.memberships m on m.id = c.membership_id
    where c.id = contribution_id and m.user_id = (select auth.uid())
  ));
create policy payouts_read_visibility on public.payouts for select to authenticated using (private.can_view_contribution(group_id, recipient_membership_id));
create policy payouts_insert_officer on public.payouts for insert to authenticated
  with check (
    private.has_group_role(group_id, array['chairperson','treasurer']::public.group_role[])
    and recorded_by = (select auth.uid())
    and exists (select 1 from public.merry_cycles c where c.id = payouts.cycle_id and c.group_id = payouts.group_id)
    and exists (select 1 from public.memberships m where m.id = payouts.recipient_membership_id and m.group_id = payouts.group_id and m.status = 'active')
  );
create policy loan_requests_read_private on public.loan_requests for select to authenticated using (private.can_view_loan(group_id, borrower_membership_id));
create policy loan_requests_insert_self on public.loan_requests for insert to authenticated
  with check (
    exists (select 1 from public.memberships m where m.id = loan_requests.borrower_membership_id and m.group_id = loan_requests.group_id and m.user_id = (select auth.uid()) and m.status = 'active')
  );
create policy loan_decisions_read_private on public.loan_request_decisions for select to authenticated using (exists (
  select 1 from public.loan_requests r where r.id = request_id and private.can_view_loan(r.group_id, r.borrower_membership_id)
));
create policy loans_read_private on public.loan_records for select to authenticated using (private.can_view_loan(group_id, borrower_membership_id));
create policy repayments_read_private on public.loan_repayments for select to authenticated using (exists (
  select 1 from public.loan_records l where l.id = loan_id and private.can_view_loan(l.group_id, l.borrower_membership_id)
));
create policy meetings_read_member on public.meetings for select to authenticated using (private.is_active_member(group_id));
create policy meetings_insert_secretary on public.meetings for insert to authenticated
  with check (private.has_group_role(group_id, array['chairperson','secretary']::public.group_role[]) and recorded_by = (select auth.uid()));
create policy attendance_read_member on public.meeting_attendance for select to authenticated using (exists (
  select 1 from public.meetings mt where mt.id = meeting_id and private.is_active_member(mt.group_id)
));
create policy attendance_insert_secretary on public.meeting_attendance for insert to authenticated
  with check (
    exists (select 1 from public.meetings mt where mt.id = meeting_attendance.meeting_id
      and private.has_group_role(mt.group_id, array['chairperson','secretary']::public.group_role[]))
    and exists (select 1 from public.memberships m join public.meetings mt on mt.group_id = m.group_id
      where mt.id = meeting_attendance.meeting_id and m.id = meeting_attendance.membership_id and m.status = 'active')
  );
create policy actions_read_member on public.meeting_actions for select to authenticated using (private.is_active_member(group_id));
create policy actions_insert_secretary on public.meeting_actions for insert to authenticated
  with check (
    private.has_group_role(group_id, array['chairperson','secretary']::public.group_role[])
    and recorded_by = (select auth.uid())
    and exists (select 1 from public.meetings mt where mt.id = meeting_actions.meeting_id and mt.group_id = meeting_actions.group_id)
    and (assigned_to is null or exists (select 1 from public.memberships m where m.id = meeting_actions.assigned_to and m.group_id = meeting_actions.group_id))
  );
create policy votes_read_member on public.votes for select to authenticated using (private.is_active_member(group_id));
create policy options_read_member on public.vote_options for select to authenticated using (exists (
  select 1 from public.votes v where v.id = vote_id and private.is_active_member(v.group_id)
));
create policy vote_eligibility_read_self on public.vote_eligibility for select to authenticated using (exists (
  select 1 from public.memberships m where m.id = membership_id and m.user_id = (select auth.uid())
));
create policy audit_read_member on public.audit_events for select to authenticated using (private.is_active_member(group_id));

revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant usage on schema private to authenticated;
grant select on public.profiles, public.groups, public.memberships, public.group_rule_versions,
  public.join_requests, public.merry_cycles, public.cycle_positions, public.contributions,
  public.contribution_corrections, public.payouts, public.loan_requests, public.loan_request_decisions,
  public.loan_records, public.loan_repayments, public.meetings, public.meeting_attendance,
  public.meeting_actions, public.votes, public.vote_options, public.vote_eligibility, public.audit_events
  to authenticated;
grant select on public.website_terms_versions to anon, authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant update (name, contribution_visibility, loan_approval_mode, loan_detail_officer_roles, updated_at)
  on public.groups to authenticated;
grant insert on public.contributions, public.contribution_corrections, public.payouts,
  public.merry_cycles, public.cycle_positions, public.loan_requests, public.meetings,
  public.meeting_actions to authenticated;
grant insert on public.meeting_attendance to authenticated;

revoke all on function private.is_active_member(uuid) from public, anon;
revoke all on function private.has_group_role(uuid, public.group_role[]) from public, anon;
revoke all on function private.can_view_profile(uuid) from public, anon;
revoke all on function private.can_view_contribution(uuid, uuid) from public, anon;
revoke all on function private.can_view_loan(uuid, uuid) from public, anon;
grant execute on function private.is_active_member(uuid) to authenticated;
grant execute on function private.has_group_role(uuid, public.group_role[]) to authenticated;
grant execute on function private.can_view_profile(uuid) to authenticated;
grant execute on function private.can_view_contribution(uuid, uuid) to authenticated;
grant execute on function private.can_view_loan(uuid, uuid) to authenticated;

revoke all on function public.create_group(text, text, jsonb) from public, anon;
revoke all on function public.create_group_invite(uuid, timestamptz) from public, anon;
revoke all on function public.lookup_group_invite(text) from public;
revoke all on function public.request_group_join(text, text, uuid) from public, anon;
revoke all on function public.review_join_request(uuid, boolean) from public, anon;
revoke all on function public.create_vote(uuid, text, text[], public.vote_visibility, timestamptz, smallint, smallint, uuid[], public.vote_proposal_type, jsonb) from public, anon;
revoke all on function public.cast_vote(uuid, uuid) from public, anon;
revoke all on function public.close_vote(uuid) from public, anon;
revoke all on function public.vote_results(uuid) from public, anon;
revoke all on function public.decide_loan_request(uuid, boolean, numeric, date, uuid) from public, anon;
revoke all on function public.record_loan_repayment(uuid, numeric, timestamptz, text) from public, anon;
revoke all on function public.group_financial_summary(uuid) from public, anon;
grant execute on function public.create_group(text, text, jsonb) to authenticated;
grant execute on function public.create_group_invite(uuid, timestamptz) to authenticated;
grant execute on function public.lookup_group_invite(text) to anon, authenticated;
grant execute on function public.request_group_join(text, text, uuid) to authenticated;
grant execute on function public.review_join_request(uuid, boolean) to authenticated;
grant execute on function public.create_vote(uuid, text, text[], public.vote_visibility, timestamptz, smallint, smallint, uuid[], public.vote_proposal_type, jsonb) to authenticated;
grant execute on function public.cast_vote(uuid, uuid) to authenticated;
grant execute on function public.close_vote(uuid) to authenticated;
grant execute on function public.vote_results(uuid) to authenticated;
grant execute on function public.decide_loan_request(uuid, boolean, numeric, date, uuid) to authenticated;
grant execute on function public.record_loan_repayment(uuid, numeric, timestamptz, text) to authenticated;
grant execute on function public.group_financial_summary(uuid) to authenticated;
