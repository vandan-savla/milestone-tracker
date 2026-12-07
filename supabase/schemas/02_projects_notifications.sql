-- Project commands take an actor ID from a verified server session.
create function app_private.has_verified_email(p_user_id uuid, p_expected_email text default null)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select exists (
        select 1 from auth.users as account
        where account.id = p_user_id and account.email_confirmed_at is not null and account.email is not null
          and (p_expected_email is null or lower(btrim(account.email)) = p_expected_email)
    );
$$;

create function app_private.provision_profile(p_user_id uuid, p_display_name text) returns uuid
language plpgsql set search_path = '' as $$
begin
    if not app_private.has_verified_email(p_user_id) then
        raise exception 'Verified account required' using errcode = '42501';
    end if;
    insert into public.profiles (user_id, display_name)
    values (p_user_id, btrim(p_display_name)) on conflict (user_id) do nothing;
    return p_user_id;
end;
$$;

create function app_private.project_role(p_project uuid, p_actor uuid) returns text
language plpgsql set search_path = '' as $$
declare
    actor_role text;
begin
    select case when project.freelancer_user_id = p_actor then 'freelancer' else 'client' end into actor_role
    from public.projects as project join public.profiles as profile on profile.user_id = p_actor
    where project.id = p_project and p_actor in (project.freelancer_user_id, project.client_user_id)
      and profile.deactivated_at is null for share of profile;
    if actor_role is null then
        raise exception 'Active project member required' using errcode = '42501';
    end if;
    return actor_role;
end;
$$;

create function app_private.create_project(
    p_actor uuid, p_title text, p_summary text default '', p_currency text default 'INR',
    p_timezone text default 'Asia/Kolkata', p_details jsonb default '{}'
) returns uuid language plpgsql set search_path = '' as $$
declare
    project_id uuid;
begin
    perform 1 from public.profiles where user_id = p_actor and deactivated_at is null for share;
    if not found then
        raise exception 'Active profile required' using errcode = '42501';
    end if;
    if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
        raise exception 'Invalid project timezone' using errcode = '22023';
    end if;

    insert into public.projects (freelancer_user_id, title, summary, currency, timezone, details)
    values (p_actor, p_title, p_summary, p_currency, p_timezone, p_details) returning id into project_id;
    return project_id;
end;
$$;

-- These fields are workspace metadata. Signed commercial terms are stored on the agreement version.
create function app_private.update_project_details(
    p_project uuid, p_actor uuid, p_title text, p_summary text, p_details jsonb
) returns void language plpgsql set search_path = '' as $$
begin
    perform 1 from public.projects where id = p_project for update;
    if app_private.project_role(p_project, p_actor) <> 'freelancer' then
        raise exception 'Only the freelancer can update project details' using errcode = '42501';
    end if;
    update public.projects set title = p_title, summary = p_summary, details = p_details, updated_at = clock_timestamp()
    where id = p_project;
end;
$$;

create function app_private.notify_parties(
    p_project uuid, p_key text, p_title text, p_exclude uuid default null, p_reminder boolean default false
) returns void language sql set search_path = '' as $$
    insert into public.notifications (project_id, recipient_user_id, event_key, title, email_state, email_retry_at)
    select p_project, profile.user_id, p_key, p_title,
        case when p_reminder and not profile.email_reminders then 'skipped' else 'pending' end,
        case when not p_reminder or profile.email_reminders then clock_timestamp() end
    from public.projects as project
    join public.profiles as profile on profile.user_id in (project.freelancer_user_id, project.client_user_id)
    where project.id = p_project and profile.deactivated_at is null and profile.user_id is distinct from p_exclude
    on conflict (project_id, event_key, recipient_user_id, delivery_email) do nothing;
$$;

create function app_private.issue_project_invite(
    p_project uuid, p_actor uuid, p_email text, p_digest bytea, p_encrypted_token text, p_expires_at timestamptz
) returns uuid language plpgsql set search_path = '' as $$
declare
    project public.projects;
    new_invite_id uuid := gen_random_uuid();
    recipient text := lower(btrim(p_email));
begin
    select * into strict project from public.projects where id = p_project for update;
    if app_private.project_role(p_project, p_actor) <> 'freelancer' then
        raise exception 'Only the freelancer can invite the client' using errcode = '42501';
    end if;
    if project.client_user_id is not null or project.state <> 'draft' or nullif(recipient, '') is null
       or nullif(btrim(p_encrypted_token), '') is null or p_digest is null
       or p_expires_at is null or p_expires_at <= clock_timestamp() then
        raise exception 'An open client seat, recipient, token, and future expiry are required' using errcode = '23514';
    end if;
    if project.invite_digest = p_digest then
        raise exception 'Each invitation requires a new token' using errcode = '23514';
    end if;

    update public.notifications set email_state = 'skipped', email_retry_at = null,
        email_lease_token = null, email_lease_until = null, encrypted_invite_token = null
    where project_id = p_project and invite_id = project.invite_id and email_state in ('pending', 'sending');

    update public.projects set invite_id = new_invite_id, invite_email = recipient, invite_digest = p_digest,
        invite_expires_at = p_expires_at, invite_redeemed_at = null where id = p_project;
    insert into public.notifications (project_id, delivery_email, event_key, title, invite_id, encrypted_invite_token)
    values (p_project, recipient, 'invite:' || new_invite_id, 'Project invitation', new_invite_id, p_encrypted_token);
    return new_invite_id;
end;
$$;

create function app_private.redeem_project_invite(p_token_digest bytea, p_actor uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
    project public.projects;
    redeemed_time timestamptz;
begin
    select * into project from public.projects where invite_digest = p_token_digest for update;
    perform 1 from public.profiles where user_id = p_actor and deactivated_at is null for share;
    if not found or project.id is null or not app_private.has_verified_email(p_actor, project.invite_email) then
        raise exception 'Invitation unavailable' using errcode = '42501';
    end if;
    if project.client_user_id = p_actor and project.invite_redeemed_at is not null then
        return project.id;
    end if;
    redeemed_time := clock_timestamp();
    if project.client_user_id is not null or project.freelancer_user_id = p_actor
       or project.invite_expires_at <= redeemed_time or project.state <> 'draft'
       or not exists (select 1 from public.profiles where user_id = project.freelancer_user_id and deactivated_at is null) then
        raise exception 'Invitation unavailable' using errcode = '42501';
    end if;
    update public.projects set client_user_id = p_actor, invite_redeemed_at = redeemed_time, updated_at = redeemed_time
    where id = project.id;
    update public.notifications set email_state = 'skipped', email_retry_at = null,
        email_lease_token = null, email_lease_until = null, encrypted_invite_token = null
    where project_id = project.id and invite_id = project.invite_id and email_state in ('pending', 'sending');
    return project.id;
end;
$$;
