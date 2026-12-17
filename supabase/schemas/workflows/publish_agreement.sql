create or replace function app_private.publish_agreement(p_project uuid, p_version uuid, p_actor uuid)
returns bytea language plpgsql security definer set search_path = '' as $$
declare
    project public.projects;
    proposal public.agreements;
    previous_id uuid;
    published_time timestamptz;
    snapshot text;
    fingerprint bytea;
begin
    select * into strict project from public.projects where id = p_project for update;
    perform app_private.project_role(p_project, p_actor);
    select * into strict proposal from public.agreements where (project_id, id) = (p_project, p_version);
    if proposal.authored_by <> p_actor then
        raise exception 'Only the author can publish the proposal' using errcode = '42501';
    end if;
    if proposal.state in ('published', 'executed') then
        return proposal.content_hash;
    end if;
    select id into previous_id from public.agreements
    where project_id = p_project and plan_position is not distinct from proposal.plan_position and state <> 'draft' order by version desc limit 1;
    published_time := clock_timestamp();
    if (proposal.plan_position is null and project.state <> 'draft') or proposal.state <> 'draft' or (proposal.plan_position is null and proposal.based_on_id is distinct from previous_id)
       or (proposal.plan_position is not null and not (proposal.id = any(project.plan_versions)))
       or proposal.expires_at <= published_time
       or (proposal.schedule_mode = 'fixed'
           and proposal.expires_at > (proposal.earliest_start_date::timestamp at time zone project.timezone)) then
        raise exception 'Proposal is stale or outside its signing window' using errcode = '40001';
    end if;
    perform app_private.validate_terms(proposal.terms);
    snapshot := jsonb_build_object(
        'format_version', 1, 'project_id', p_project, 'project_title', project.title,
        'agreement_id', proposal.id, 'version', proposal.version, 'currency', project.currency, 'timezone', project.timezone,
        'terms', proposal.terms, 'earliest_start_date', proposal.earliest_start_date, 'schedule_mode', proposal.schedule_mode,
        'review_days', proposal.review_days, 'revision_days', proposal.revision_days, 'auto_accept', proposal.auto_accept,
        'expires_at', to_char(proposal.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    )::text;
    fingerprint := sha256(convert_to(snapshot, 'UTF8'));
    update public.agreements set state = 'superseded', state_changed_at = published_time, proposal_reminder_at = null
    where project_id = p_project and plan_position is not distinct from proposal.plan_position and state = 'published';
    update public.agreements set state = 'published', published_at = published_time, state_changed_at = published_time,
        canonical_terms = snapshot, content_hash = fingerprint,
        proposal_reminder_at = case when proposal.expires_at - interval '24 hours' > published_time
            then proposal.expires_at - interval '24 hours' end
    where (project_id, id) = (p_project, p_version);
    perform app_private.notify_parties(p_project, 'proposal:' || p_version, 'Proposal ready for approval', p_actor);
    return fingerprint;
end;
$$;
