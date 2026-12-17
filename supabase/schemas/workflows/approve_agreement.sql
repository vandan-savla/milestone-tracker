create or replace function app_private.approve_agreement(p_project uuid, p_version uuid, p_hash bytea, p_actor uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
    proposal public.agreements;
    actor_role text;
    consent jsonb;
    approved_time timestamptz;
    executed boolean;
    agreement_timezone text;
    start_day date;
    term record;
    duration integer;
begin
    perform 1 from public.projects where id = p_project for update;
    actor_role := app_private.project_role(p_project, p_actor);
    select * into strict proposal from public.agreements where (project_id, id) = (p_project, p_version);
    if proposal.state not in ('published', 'executed') or p_hash is distinct from proposal.content_hash then
        raise exception 'Stale agreement version or terms hash' using errcode = '40001';
    end if;
    if (actor_role = 'freelancer' and proposal.freelancer_consent is not null)
       or (actor_role = 'client' and proposal.client_consent is not null) then
        return proposal.state;
    end if;
    approved_time := clock_timestamp();
    if approved_time >= proposal.expires_at then
        raise exception 'The agreement signing window has expired' using errcode = '40001';
    end if;
    select jsonb_build_object('user_id', p_actor, 'role', actor_role, 'name', display_name,
        'approved_at', approved_time, 'content_hash', encode(p_hash, 'hex'), 'consent_version', 1,
        'consent_text', 'By approving, I agree to the terms of this version.')
    into strict consent from public.profiles where user_id = p_actor;
    executed := proposal.freelancer_consent is not null or proposal.client_consent is not null;
    update public.agreements set
        freelancer_consent = case when actor_role = 'freelancer' then consent else freelancer_consent end,
        client_consent = case when actor_role = 'client' then consent else client_consent end,
        state = case when executed then 'executed' else 'published' end,
        executed_at = case when executed then approved_time end, state_changed_at = approved_time,
        proposal_reminder_at = case when not executed then proposal_reminder_at end,
        pdf_state = case when executed then 'pending' end, pdf_retry_at = case when executed then approved_time end
    where (project_id, id) = (p_project, p_version);
    if not executed then
        return 'published';
    end if;

    agreement_timezone := proposal.canonical_terms::jsonb ->> 'timezone';
    start_day := greatest(proposal.earliest_start_date, (approved_time at time zone agreement_timezone)::date);
    if proposal.plan_position > 1 then
        select greatest(start_day, max((delivery_deadline_at at time zone agreement_timezone)::date),
            max((accepted_at at time zone agreement_timezone)::date)) into start_day
        from public.milestones where project_id=p_project and position<proposal.plan_position;
    end if;
    update public.projects set state = 'active', planned_start_date = least(planned_start_date,start_day), timezone = agreement_timezone,
        currency = proposal.canonical_terms::jsonb ->> 'currency', updated_at = approved_time where id = p_project;
    for term in select value, ordinality from jsonb_array_elements(proposal.terms -> 'milestones') with ordinality loop
        duration := (term.value ->> 'duration_days')::integer;
        insert into public.milestones (project_id, agreement_id, position, title, deliverables, amount_minor, duration_days,
            criteria, required_artifacts, details, revision_allowance, baseline_start_date, forecast_start_date,
            delivery_deadline_at, next_action_at, reminder_at)
        values (p_project, p_version, coalesce(proposal.plan_position,term.ordinality), term.value ->> 'title', term.value ->> 'deliverables',
            (term.value ->> 'amount_minor')::bigint, duration, term.value -> 'criteria',
            coalesce(term.value -> 'required_artifacts', '[]'), coalesce(term.value -> 'details', '{}'),
            coalesce((term.value ->> 'revision_allowance')::integer, 0), start_day, start_day,
            (start_day + duration)::timestamp at time zone agreement_timezone,
            start_day::timestamp at time zone agreement_timezone,
            greatest(start_day::timestamp at time zone agreement_timezone,
                ((start_day + duration)::timestamp at time zone agreement_timezone) - interval '24 hours'));
        start_day := start_day + duration;
    end loop;
    if proposal.plan_position is not null then
        perform app_private.schedule_followers(p_project,proposal.plan_position,start_day,agreement_timezone,true,'earlier_milestone_approved');
    end if;
    perform app_private.notify_parties(p_project, 'signed:' || p_version, 'Agreement signed by both parties');
    return 'executed';
end;
$$;
