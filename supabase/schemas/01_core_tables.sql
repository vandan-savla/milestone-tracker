create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated, service_role;

create table public.profiles (
    user_id uuid primary key references auth.users (id) on delete cascade,
    display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
    email_reminders boolean not null default true,
    deactivated_at timestamptz,
    created_at timestamptz not null default now()
);


create table public.projects (
    id uuid primary key default gen_random_uuid(),
    freelancer_user_id uuid not null references public.profiles (user_id),
    client_user_id uuid references public.profiles (user_id),
    title text not null check (char_length(btrim(title)) between 1 and 200),
    summary text not null default '',
    details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
    currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
    timezone text not null default 'Asia/Kolkata',
    state text not null default 'draft' check (state in ('draft', 'active', 'completed', 'closed')),
    plan_versions uuid[] not null default '{}',
    planned_start_date date,
    invite_id uuid,
    invite_email text check (invite_email <> '' and invite_email = lower(btrim(invite_email))),
    invite_digest bytea unique check (octet_length(invite_digest) = 32),
    invite_expires_at timestamptz,
    invite_redeemed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (freelancer_user_id is distinct from client_user_id),
    check (num_nonnulls(invite_id, invite_email, invite_digest, invite_expires_at) in (0, 4)),
    check (invite_redeemed_at is null or (client_user_id is not null and invite_redeemed_at < invite_expires_at))
);

create index projects_freelancer_idx on public.projects (freelancer_user_id, created_at desc, id);
create index projects_client_idx on public.projects (client_user_id, created_at desc, id) where client_user_id is not null;

create table public.agreements (
    project_id uuid not null references public.projects (id),
    id uuid not null default gen_random_uuid(),
    version integer not null check (version > 0),
    plan_position integer check (plan_position > 0),
    based_on_id uuid,
    authored_by uuid not null references public.profiles (user_id),
    state text not null default 'draft'
        check (state in ('draft', 'published', 'superseded', 'withdrawn', 'expired', 'executed')),
    terms jsonb not null check (jsonb_typeof(terms) = 'object'),
    earliest_start_date date not null,
    schedule_mode text not null default 'relative' check (schedule_mode in ('relative', 'fixed')),
    review_days integer not null default 7 check (review_days > 0),
    revision_days integer not null default 3 check (revision_days > 0),
    auto_accept boolean not null default false,
    expires_at timestamptz not null,
    proposal_reminder_at timestamptz,
    canonical_terms text,
    content_hash bytea,
    published_at timestamptz,
    state_changed_at timestamptz not null default clock_timestamp(),
    executed_at timestamptz,
    freelancer_consent jsonb check (jsonb_typeof(freelancer_consent) = 'object'),
    client_consent jsonb check (jsonb_typeof(client_consent) = 'object'),
    pdf_state text check (pdf_state in ('pending', 'rendering', 'ready', 'failed')),
    pdf_metadata jsonb check (jsonb_typeof(pdf_metadata) = 'object'),
    pdf_retry_at timestamptz,
    pdf_attempts integer not null default 0 check (pdf_attempts between 0 and 5),
    pdf_lease_token uuid,
    pdf_lease_until timestamptz,
    pdf_error_code text,
    created_at timestamptz not null default clock_timestamp(),
    primary key (project_id, id),
    unique (project_id, version),
    foreign key (project_id, based_on_id) references public.agreements (project_id, id),
    check ((state = 'executed') = (pdf_state is not null)),
    check ((pdf_state is not distinct from 'ready') = (pdf_metadata is not null)),
    check ((pdf_state is not distinct from 'pending') = (pdf_retry_at is not null)),
    check ((pdf_state is not distinct from 'rendering') = (pdf_lease_token is not null)),
    check ((pdf_lease_token is null) = (pdf_lease_until is null)),
    check (id is distinct from based_on_id),
    check ((state = 'draft') = (published_at is null)),
    check ((published_at is null) = (canonical_terms is null)),
    check ((canonical_terms is null) = (content_hash is null)),
    check (content_hash = sha256(convert_to(canonical_terms, 'UTF8'))),
    check ((state = 'executed') = (executed_at is not null)),
    check ((state = 'executed') = (freelancer_consent is not null and client_consent is not null)),
    check (state <> 'draft' or (freelancer_consent is null and client_consent is null)),
    check (published_at < expires_at),
    check (executed_at >= published_at and executed_at < expires_at)
);

create unique index agreements_one_published_idx on public.agreements (project_id) where state = 'published';
create unique index agreements_one_executed_idx on public.agreements (project_id) where state = 'executed';
create index agreements_author_idx on public.agreements (authored_by);
create index agreements_parent_idx on public.agreements (project_id, based_on_id) where based_on_id is not null;

create index agreements_expiry_idx on public.agreements (expires_at, project_id) where state = 'published';
create index agreements_reminder_idx on public.agreements (proposal_reminder_at, project_id)
    where proposal_reminder_at is not null;
create index agreements_pdf_due_idx on public.agreements (pdf_retry_at, project_id, id) where pdf_state = 'pending';
create index agreements_pdf_lease_idx on public.agreements (pdf_lease_until) where pdf_state = 'rendering';

create table public.milestones (
    project_id uuid not null,
    id uuid not null default gen_random_uuid(),
    agreement_id uuid not null,
    position integer not null check (position > 0),
    title text not null check (btrim(title) <> ''),
    deliverables text not null check (btrim(deliverables) <> ''),
    amount_minor bigint not null check (amount_minor >= 0),
    duration_days integer not null check (duration_days > 0),
    details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
    criteria jsonb not null check (jsonb_typeof(criteria) = 'array'),
    required_artifacts jsonb not null default '[]' check (jsonb_typeof(required_artifacts) = 'array'),
    revision_allowance integer not null check (revision_allowance >= 0),
    revisions_used integer not null default 0 check (revisions_used >= 0 and revisions_used <= revision_allowance),
    state text not null default 'not_started' check (state in (
        'not_started', 'in_progress', 'submitted', 'revision_requested', 'review_overdue', 'accepted'
    )),
    baseline_start_date date not null,
    forecast_start_date date not null check (forecast_start_date >= baseline_start_date),
    delivery_deadline_at timestamptz not null,
    schedule_generation integer not null default 1 check (schedule_generation > 0),
    schedule_log jsonb not null default '[]' check (jsonb_typeof(schedule_log) = 'array'),
    schedule_at_risk boolean not null default false,
    submissions jsonb not null default '[]' check (jsonb_typeof(submissions) = 'array'),
    review_due_at timestamptz,
    revision_due_at timestamptz,
    next_action_at timestamptz,
    reminder_at timestamptz,
    actual_started_at timestamptz,
    accepted_at timestamptz,
    primary key (project_id, id),
    unique (project_id, position),
    foreign key (project_id, agreement_id) references public.agreements (project_id, id),
    check ((state = 'not_started') = (actual_started_at is null)),
    check ((state = 'accepted') = (accepted_at is not null)),
    check (accepted_at >= actual_started_at),
    check ((state = 'submitted') = (review_due_at is not null)),
    check ((state = 'revision_requested') = (revision_due_at is not null))
);

create index milestones_agreement_idx on public.milestones (project_id, agreement_id);

create index milestones_action_idx on public.milestones (next_action_at, project_id) where next_action_at is not null;
create index milestones_reminder_idx on public.milestones (reminder_at, project_id) where reminder_at is not null;

create table public.notifications (
    id bigint generated always as identity primary key,
    project_id uuid not null references public.projects (id),
    recipient_user_id uuid references public.profiles (user_id),
    delivery_email text,
    event_key text not null,
    title text not null check (btrim(title) <> ''),
    invite_id uuid,
    encrypted_invite_token text,
    email_state text not null default 'pending'
        check (email_state in ('pending', 'sending', 'sent', 'failed', 'skipped')),
    email_retry_at timestamptz default clock_timestamp(),
    email_attempts integer not null default 0 check (email_attempts between 0 and 5),
    email_lease_token uuid,
    email_lease_until timestamptz,
    email_error_code text,
    created_at timestamptz not null default clock_timestamp(),
    read_at timestamptz check (read_at >= created_at),
    unique nulls not distinct (project_id, event_key, recipient_user_id, delivery_email),
    check (num_nonnulls(recipient_user_id, delivery_email) = 1),
    check ((delivery_email is null) = (invite_id is null)),
    check (encrypted_invite_token is null or invite_id is not null),
    check (invite_id is null or email_state in ('sent', 'failed', 'skipped') or encrypted_invite_token is not null),
    check ((email_state = 'pending') = (email_retry_at is not null)),
    check ((email_state = 'sending') = (email_lease_token is not null)),
    check ((email_lease_token is null) = (email_lease_until is null))
);

create index notifications_inbox_idx on public.notifications (recipient_user_id, created_at desc, id desc);
create index notifications_unread_idx on public.notifications (recipient_user_id, id) where read_at is null;
create index notifications_email_due_idx on public.notifications (email_retry_at, id) where email_state = 'pending';
create index notifications_email_lease_idx on public.notifications (email_lease_until) where email_state = 'sending';
