-- A published row is an immutable snapshot. Only its lifecycle and empty consent slots can change.
create function app_private.guard_agreement() returns trigger
language plpgsql set search_path = '' as $$
begin
    if tg_op = 'INSERT' then
        if new.state <> 'draft' then
            raise exception 'New agreements must be drafts' using errcode = '23514';
        end if;
        return new;
    end if;
    if tg_op = 'DELETE' then
        if old.state <> 'draft' then
            raise exception 'Published agreement cannot be deleted' using errcode = '23514';
        end if;
        return old;
    end if;
    if (new.project_id, new.id, new.version, new.based_on_id, new.authored_by, new.created_at)
       is distinct from (old.project_id, old.id, old.version, old.based_on_id, old.authored_by, old.created_at) then
        raise exception 'Agreement version identity is immutable' using errcode = '23514';
    end if;
    if (old.state = 'draft' and new.state not in ('draft', 'published'))
       or (old.state = 'published' and new.state = 'draft')
       or (old.state not in ('draft', 'published') and
            (to_jsonb(new) - array['pdf_state', 'pdf_metadata', 'pdf_retry_at', 'pdf_attempts', 'pdf_lease_token', 'pdf_lease_until', 'pdf_error_code'])
            is distinct from
            (to_jsonb(old) - array['pdf_state', 'pdf_metadata', 'pdf_retry_at', 'pdf_attempts', 'pdf_lease_token', 'pdf_lease_until', 'pdf_error_code']))
       or (old.pdf_state = 'ready' and new is distinct from old)
       or (old.state = 'published' and (new.terms, new.earliest_start_date, new.schedule_mode, new.review_days,
            new.revision_days, new.auto_accept, new.expires_at, new.canonical_terms, new.content_hash, new.published_at)
          is distinct from (old.terms, old.earliest_start_date, old.schedule_mode, old.review_days,
            old.revision_days, old.auto_accept, old.expires_at, old.canonical_terms, old.content_hash, old.published_at))
       or (old.freelancer_consent is not null and new.freelancer_consent is distinct from old.freelancer_consent)
       or (old.client_consent is not null and new.client_consent is distinct from old.client_consent) then
        raise exception 'Published terms and recorded consents are immutable' using errcode = '23514';
    end if;
    return new;
end;
$$;

create trigger guard_agreement before insert or update or delete on public.agreements
    for each row execute function app_private.guard_agreement();

create function app_private.save_agreement_draft(
    p_project uuid, p_actor uuid, p_terms jsonb, p_start date, p_expiry timestamptz,
    p_mode text default 'relative', p_review_days integer default 7, p_revision_days integer default 3,
    p_auto_accept boolean default false, p_draft uuid default null
) returns uuid language plpgsql set search_path = '' as $$
declare
    draft_id uuid;
    parent_id uuid;
begin
    perform 1 from public.projects where id = p_project and state = 'draft' for update;
    if not found then
        raise exception 'Project is unavailable for negotiation' using errcode = '55000';
    end if;
    perform app_private.project_role(p_project, p_actor);
    if p_draft is null then
        select id into parent_id from public.agreements
        where project_id = p_project and state <> 'draft' order by version desc limit 1;
        insert into public.agreements (project_id, version, based_on_id, authored_by, terms,
            earliest_start_date, expires_at, schedule_mode, review_days, revision_days, auto_accept)
        values (p_project, (select coalesce(max(version), 0) + 1 from public.agreements where project_id = p_project),
            parent_id, p_actor, p_terms, p_start, p_expiry, p_mode, p_review_days, p_revision_days, p_auto_accept)
        returning id into draft_id;
    else
        update public.agreements set terms = p_terms, earliest_start_date = p_start, expires_at = p_expiry,
            schedule_mode = p_mode, review_days = p_review_days, revision_days = p_revision_days, auto_accept = p_auto_accept
        where (project_id, id, authored_by, state) = (p_project, p_draft, p_actor, 'draft')
        returning id into draft_id;
        if not found then
            raise exception 'Editable draft not found' using errcode = '42501';
        end if;
    end if;
    return draft_id;
end;
$$;

-- Draft terms contain scope, exclusions, and an ordered milestones array. Criterion keys are stable per milestone.
create function app_private.validate_terms(p_terms jsonb) returns void
language plpgsql set search_path = '' as $$
declare
    milestone jsonb;
    criterion jsonb;
begin
    if nullif(btrim(p_terms ->> 'scope'), '') is null
       or jsonb_typeof(p_terms -> 'milestones') is distinct from 'array'
       or jsonb_typeof(coalesce(p_terms -> 'exclusions', '[]')) <> 'array' then
        raise exception 'Contract scope and a milestone list are required' using errcode = '23514';
    end if;
    if jsonb_array_length(p_terms -> 'milestones') = 0 then
        raise exception 'At least one milestone is required' using errcode = '23514';
    end if;
    for milestone in select value from jsonb_array_elements(p_terms -> 'milestones') loop
        if nullif(btrim(milestone ->> 'title'), '') is null or nullif(btrim(milestone ->> 'deliverables'), '') is null
           or coalesce((milestone ->> 'amount_minor')::bigint, -1) < 0 or coalesce((milestone ->> 'duration_days')::integer, 0) < 1
           or coalesce((milestone ->> 'revision_allowance')::integer, 0) < 0
           or jsonb_typeof(coalesce(milestone -> 'details', '{}')) <> 'object'
           or jsonb_typeof(milestone -> 'criteria') is distinct from 'array'
           or jsonb_typeof(coalesce(milestone -> 'required_artifacts', '[]')) <> 'array' then
            raise exception 'Invalid milestone terms' using errcode = '23514';
        end if;
        for criterion in select value from jsonb_array_elements(milestone -> 'criteria') loop
            if coalesce(criterion ->> 'key', '') !~ '^[A-Za-z0-9_-]{1,64}$'
               or nullif(btrim(criterion ->> 'description'), '') is null
               or jsonb_typeof(coalesce(criterion -> 'mandatory', 'true')) <> 'boolean' then
                raise exception 'Invalid acceptance criterion' using errcode = '23514';
            end if;
        end loop;
        if exists (select 1 from jsonb_array_elements(milestone -> 'criteria')
            group by value ->> 'key' having count(*) > 1) then
            raise exception 'Duplicate criterion key' using errcode = '23514';
        end if;
        if exists (select 1 from jsonb_array_elements_text(coalesce(milestone -> 'required_artifacts', '[]'))
            where value is null or btrim(value) = '') then
            raise exception 'Required artifacts must have nonempty names' using errcode = '23514';
        end if;
    end loop;
end;
$$;

create function app_private.publish_agreement(p_project uuid, p_version uuid, p_actor uuid)
returns bytea language plpgsql set search_path = '' as $$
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
    where project_id = p_project and state <> 'draft' order by version desc limit 1;
    published_time := clock_timestamp();
    if project.state <> 'draft' or proposal.state <> 'draft' or proposal.based_on_id is distinct from previous_id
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
    where project_id = p_project and state = 'published';
    update public.agreements set state = 'published', published_at = published_time, state_changed_at = published_time,
        canonical_terms = snapshot, content_hash = fingerprint,
        proposal_reminder_at = case when proposal.expires_at - interval '24 hours' > published_time
            then proposal.expires_at - interval '24 hours' end
    where (project_id, id) = (p_project, p_version);
    perform app_private.notify_parties(p_project, 'proposal:' || p_version, 'Proposal ready for approval', p_actor);
    return fingerprint;
end;
$$;

create function app_private.withdraw_agreement(p_project uuid, p_version uuid, p_actor uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
    perform 1 from public.projects where id = p_project for update;
    perform app_private.project_role(p_project, p_actor);
    update public.agreements set state = 'withdrawn', state_changed_at = clock_timestamp(), proposal_reminder_at = null
    where (project_id, id) = (p_project, p_version) and state = 'published' and expires_at > clock_timestamp();
    if not found then
        return false;
    end if;
    perform app_private.notify_parties(p_project, 'withdrawn:' || p_version, 'Proposal withdrawn', p_actor);
    return true;
end;
$$;

create function app_private.approve_agreement(p_project uuid, p_version uuid, p_hash bytea, p_actor uuid)
returns text language plpgsql set search_path = '' as $$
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
    update public.projects set state = 'active', planned_start_date = start_day, timezone = agreement_timezone,
        currency = proposal.canonical_terms::jsonb ->> 'currency', updated_at = approved_time where id = p_project;
    for term in select value, ordinality from jsonb_array_elements(proposal.terms -> 'milestones') with ordinality loop
        duration := (term.value ->> 'duration_days')::integer;
        insert into public.milestones (project_id, agreement_id, position, title, deliverables, amount_minor, duration_days,
            criteria, required_artifacts, details, revision_allowance, baseline_start_date, forecast_start_date,
            delivery_deadline_at, next_action_at, reminder_at)
        values (p_project, p_version, term.ordinality, term.value ->> 'title', term.value ->> 'deliverables',
            (term.value ->> 'amount_minor')::bigint, duration, term.value -> 'criteria',
            coalesce(term.value -> 'required_artifacts', '[]'), coalesce(term.value -> 'details', '{}'),
            coalesce((term.value ->> 'revision_allowance')::integer, 0), start_day, start_day,
            (start_day + duration)::timestamp at time zone agreement_timezone,
            start_day::timestamp at time zone agreement_timezone,
            greatest(start_day::timestamp at time zone agreement_timezone,
                ((start_day + duration)::timestamp at time zone agreement_timezone) - interval '24 hours'));
        start_day := start_day + duration;
    end loop;
    perform app_private.notify_parties(p_project, 'signed:' || p_version, 'Agreement signed by both parties');
    return 'executed';
end;
$$;
