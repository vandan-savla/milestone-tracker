-- Apply as the database owner in one transaction after 07_data_api.sql.
-- Ordinary writes use the requesting user's JWT and column-level grants.
drop function if exists public.api_provision_profile(uuid, text);
drop function if exists public.api_create_project(uuid, text, text, text, text, jsonb);
drop function if exists public.api_update_project_details(uuid, uuid, text, text, jsonb);
drop function if exists public.api_issue_project_invite(uuid, uuid, text, text, text, timestamptz);
drop function if exists app_private.provision_profile(uuid, text);
drop function if exists app_private.create_project(uuid, text, text, text, text, jsonb);
drop function if exists app_private.update_project_details(uuid, uuid, text, text, jsonb);
drop function if exists app_private.issue_project_invite(uuid, uuid, text, bytea, text, timestamptz);

create or replace function app_private.can_create_profile()
returns boolean language sql stable security definer set search_path = '' as $$
    select app_private.has_verified_email(auth.uid());
$$;
revoke all on function app_private.can_create_profile() from public, anon, service_role;
grant execute on function app_private.can_create_profile() to authenticated;

grant insert (user_id, display_name) on public.profiles to authenticated;
grant insert (freelancer_user_id, title, summary, currency, timezone, details) on public.projects to authenticated;
grant update (title, summary, details) on public.projects to authenticated;

drop policy if exists insert_own_profile on public.profiles;
create policy insert_own_profile on public.profiles for insert to authenticated
    with check (user_id = (select auth.uid()) and (select app_private.can_create_profile()));

drop policy if exists insert_own_project on public.projects;
create policy insert_own_project on public.projects for insert to authenticated
    with check (freelancer_user_id in (select user_id from public.profiles));

drop policy if exists update_own_project on public.projects;
create policy update_own_project on public.projects for update to authenticated
    using (freelancer_user_id in (select user_id from public.profiles))
    with check (freelancer_user_id in (select user_id from public.profiles));

create or replace function app_private.check_project_timezone()
returns trigger language plpgsql set search_path = '' as $$
begin
    if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
        raise exception 'Invalid project timezone' using errcode = '22023';
    end if;
    return new;
end;
$$;

create or replace function app_private.touch_project_details()
returns trigger language plpgsql set search_path = '' as $$
begin
    new.updated_at := clock_timestamp();
    return new;
end;
$$;

revoke all on function app_private.check_project_timezone(), app_private.touch_project_details()
    from public, anon, authenticated, service_role;
drop trigger if exists check_project_timezone on public.projects;
create trigger check_project_timezone before insert or update of timezone on public.projects
    for each row execute function app_private.check_project_timezone();
drop trigger if exists touch_project_details on public.projects;
create trigger touch_project_details before update of title, summary, details on public.projects
    for each row execute function app_private.touch_project_details();

create or replace function app_private.issue_project_invite(p_project uuid, p_actor uuid, p_email text)
returns table (id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
    project public.projects;
    invite uuid := gen_random_uuid();
    expiry timestamptz := clock_timestamp() + interval '7 days';
    recipient text := lower(btrim(p_email));
begin
    select projects.* into strict project from public.projects where projects.id = p_project for update;
    if app_private.project_role(p_project, p_actor) <> 'freelancer' then
        raise exception 'Only the freelancer can invite the client' using errcode = '42501';
    end if;
    if project.client_user_id is not null or project.state <> 'draft' or nullif(recipient, '') is null then
        raise exception 'An open client seat and recipient email are required' using errcode = '23514';
    end if;

    -- Supersede any pending legacy email when a link is reissued.
    update public.notifications set email_state = 'skipped', email_retry_at = null,
        email_lease_token = null, email_lease_until = null, encrypted_invite_token = null
    where project_id = p_project and invite_id = project.invite_id and email_state in ('pending', 'sending');

    update public.projects set invite_id = invite, invite_email = recipient,
        invite_digest = sha256(convert_to(invite::text, 'UTF8')),
        invite_expires_at = expiry, invite_redeemed_at = null where projects.id = p_project;
    return query select invite, expiry;
end;
$$;

create or replace function public.api_issue_project_invite(p_project uuid, p_actor uuid, p_email text)
returns table (id uuid, expires_at timestamptz) language sql security invoker set search_path = '' as $$
    select * from app_private.issue_project_invite(p_project, p_actor, p_email);
$$;

revoke all on function app_private.issue_project_invite(uuid, uuid, text), public.api_issue_project_invite(uuid, uuid, text)
    from public, anon, authenticated;
grant execute on function app_private.issue_project_invite(uuid, uuid, text), public.api_issue_project_invite(uuid, uuid, text)
    to service_role;
grant execute on function app_private.issue_project_invite(uuid, uuid, text) to milestone_backend;

notify pgrst, 'reload schema';
