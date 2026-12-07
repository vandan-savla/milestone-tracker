-- Grant the backend group to a dedicated server login outside this script.
do $$
begin
    if not exists (select 1 from pg_catalog.pg_roles where rolname = 'milestone_backend') then
        create role milestone_backend nologin;
    elsif exists (select 1 from pg_catalog.pg_roles where rolname = 'milestone_backend' and rolcanlogin) then
        raise exception 'milestone_backend must be a NOLOGIN group role';
    end if;
end;
$$;

grant usage on schema public, app_private to milestone_backend;
revoke all on all functions in schema app_private from public, anon, authenticated, service_role;
grant execute on all functions in schema app_private to milestone_backend;

grant usage on sequence public.notifications_id_seq to milestone_backend;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.agreements enable row level security;
alter table public.milestones enable row level security;
alter table public.notifications enable row level security;

revoke all on table public.profiles, public.projects, public.agreements, public.milestones, public.notifications
    from public, anon, authenticated, service_role;
grant select, insert, update on table public.profiles, public.projects, public.agreements, public.milestones, public.notifications to milestone_backend;
grant delete on public.agreements to milestone_backend;

grant select on table public.profiles, public.milestones to authenticated;
grant select (id, freelancer_user_id, client_user_id, title, summary, details, currency, timezone, state,
    planned_start_date, created_at, updated_at) on public.projects to authenticated;
grant select (project_id, id, version, based_on_id, authored_by, state, terms, earliest_start_date, schedule_mode,
    review_days, revision_days, auto_accept, expires_at, canonical_terms, content_hash, published_at, state_changed_at,
    executed_at, freelancer_consent, client_consent, pdf_state, pdf_metadata, created_at) on public.agreements to authenticated;
grant select (id, project_id, recipient_user_id, event_key, title, created_at, read_at) on public.notifications to authenticated;
grant update (display_name, email_reminders) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy trusted_backend on public.profiles for all to milestone_backend using (true) with check (true);
create policy trusted_backend on public.projects for all to milestone_backend using (true) with check (true);
create policy trusted_backend on public.agreements for all to milestone_backend using (true) with check (true);
create policy trusted_backend on public.milestones for all to milestone_backend using (true) with check (true);
create policy trusted_backend on public.notifications for all to milestone_backend using (true) with check (true);

create policy read_own_profile on public.profiles for select to authenticated
    using (user_id = (select auth.uid()) and deactivated_at is null);
create policy update_own_profile on public.profiles for update to authenticated
    using (user_id = (select auth.uid()) and deactivated_at is null)
    with check (user_id = (select auth.uid()) and deactivated_at is null);

create policy read_project on public.projects for select to authenticated
    using (freelancer_user_id in (select user_id from public.profiles)
        or client_user_id in (select user_id from public.profiles));
create policy read_agreements on public.agreements for select to authenticated
    using (project_id in (select id from public.projects) and (state <> 'draft' or authored_by = (select auth.uid())));
create policy read_milestones on public.milestones for select to authenticated using (project_id in (select id from public.projects));

create policy read_own_notifications on public.notifications for select to authenticated
    using (recipient_user_id in (select user_id from public.profiles) and project_id in (select id from public.projects));
create policy update_own_notifications on public.notifications for update to authenticated
    using (recipient_user_id in (select user_id from public.profiles) and project_id in (select id from public.projects))
    with check (recipient_user_id in (select user_id from public.profiles) and project_id in (select id from public.projects));
