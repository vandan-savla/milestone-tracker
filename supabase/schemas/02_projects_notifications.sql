-- Project commands take an actor ID from a verified server session.
create function app_private.has_verified_email(p_user_id uuid, p_expected_email text default null)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
    select exists (
        select 1 from auth.users as account
        where account.id = p_user_id and account.email_confirmed_at is not null and account.email is not null
          and (p_expected_email is null or lower(btrim(account.email)) = p_expected_email)
    );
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
