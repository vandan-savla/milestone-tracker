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
    perform app_private.project_role(p_project, p_actor);
    if project.created_by <> p_actor then
        raise exception 'Only the project creator can invite the other participant' using errcode = '42501';
    end if;
    if num_nonnulls(project.client_user_id, project.freelancer_user_id) <> 1
       or project.state <> 'draft' or nullif(recipient, '') is null
       or app_private.has_verified_email(p_actor, recipient) then
        raise exception 'An open seat and another recipient email are required' using errcode = '23514';
    end if;

    update public.notifications set email_state = 'skipped', email_retry_at = null,
        email_lease_token = null, email_lease_until = null, encrypted_invite_token = null
    where project_id = p_project and invite_id = project.invite_id and email_state in ('pending', 'sending');

    update public.projects set invite_id = invite, invite_email = recipient,
        invite_digest = sha256(convert_to(invite::text, 'UTF8')),
        invite_expires_at = expiry, invite_redeemed_at = null where projects.id = p_project;
    return query select invite, expiry;
end;
$$;

create or replace function app_private.redeem_project_invite(p_token_digest bytea, p_actor uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    project public.projects;
    redeemed_time timestamptz;
begin
    select * into project from public.projects where invite_digest = p_token_digest for update;
    perform 1 from public.profiles where user_id = p_actor and deactivated_at is null for share;
    if not found or project.id is null or not app_private.has_verified_email(p_actor, project.invite_email) then
        raise exception 'Invitation unavailable' using errcode = '42501';
    end if;
    if p_actor <> project.created_by and p_actor in (project.client_user_id, project.freelancer_user_id)
       and project.invite_redeemed_at is not null then
        return project.id;
    end if;
    redeemed_time := clock_timestamp();
    if num_nonnulls(project.client_user_id, project.freelancer_user_id) <> 1
       or p_actor = project.created_by or project.invite_expires_at <= redeemed_time or project.state <> 'draft'
       or not exists (select 1 from public.profiles where user_id = project.created_by and deactivated_at is null) then
        raise exception 'Invitation unavailable' using errcode = '42501';
    end if;
    update public.projects set client_user_id = coalesce(client_user_id, p_actor),
        freelancer_user_id = coalesce(freelancer_user_id, p_actor),
        invite_redeemed_at = redeemed_time, updated_at = redeemed_time
    where id = project.id;
    update public.notifications set email_state = 'skipped', email_retry_at = null,
        email_lease_token = null, email_lease_until = null, encrypted_invite_token = null
    where project_id = project.id and invite_id = project.invite_id and email_state in ('pending', 'sending');
    if exists (select 1 from public.agreements where project_id = project.id and state = 'published'
          and expires_at > redeemed_time) then
        perform app_private.notify_parties(project.id, 'invite-offers:' || project.invite_id, 'Milestone terms ready to review', project.created_by);
    end if;
    return project.id;
end;
$$;
