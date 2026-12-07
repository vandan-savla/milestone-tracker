create function app_private.guard_milestone_terms() returns trigger
language plpgsql set search_path = '' as $$
declare
    previous_count integer := jsonb_array_length(old.submissions);
    current_count integer := jsonb_array_length(new.submissions);
    last_index integer := previous_count - 1;
    last_review jsonb := old.submissions -> last_index -> 'review';
    updated_review jsonb := new.submissions -> last_index -> 'review';
begin
    if new.submissions is distinct from old.submissions then
        if current_count = previous_count + 1 then
            if (new.submissions - previous_count) is distinct from old.submissions
               or (previous_count > 0 and last_review ->> 'status' not in ('revision_requested', 'withdrawn'))
               or (new.submissions -> previous_count -> 'review' ->> 'status') is distinct from 'open' then
                raise exception 'Submission versions can only be appended after a closed round' using errcode = '23514';
            end if;
        elsif current_count <> previous_count or previous_count = 0
           or (new.submissions - last_index) is distinct from (old.submissions - last_index)
           or ((new.submissions -> last_index) - 'review') is distinct from ((old.submissions -> last_index) - 'review')
           or (last_review ->> 'status') is distinct from 'open'
           or (last_review ? 'partial_proposal'
               and (updated_review -> 'partial_proposal') is distinct from (last_review -> 'partial_proposal')) then
            raise exception 'Published evidence and closed reviews are immutable' using errcode = '23514';
        end if;
    end if;
    if (new.project_id, new.id, new.agreement_id, new.position, new.title, new.deliverables,
        new.amount_minor, new.duration_days, new.details, new.criteria, new.required_artifacts, new.revision_allowance, new.baseline_start_date)
       is distinct from (old.project_id, old.id, old.agreement_id, old.position, old.title, old.deliverables,
        old.amount_minor, old.duration_days, old.details, old.criteria, old.required_artifacts, old.revision_allowance, old.baseline_start_date)
       or (old.state = 'accepted' and new is distinct from old) then
        raise exception 'Signed milestone commitments cannot be rewritten' using errcode = '23514';
    end if;
    return new;
end;
$$;


create trigger guard_milestone_terms before update on public.milestones
    for each row execute function app_private.guard_milestone_terms();

-- Call with the project lock held. A delayed scheduler does not postpone an eligible start.
create function app_private.start_milestone(p_project uuid, p_milestone uuid, p_now timestamptz)
returns boolean language plpgsql set search_path = '' as $$
declare
    milestone public.milestones;
    project_timezone text;
    previous_acceptance timestamptz;
    effective_start timestamptz;
begin
    select * into strict milestone from public.milestones where (project_id, id) = (p_project, p_milestone);
    if milestone.state <> 'not_started' then
        return false;
    end if;
    select timezone into strict project_timezone from public.projects where id = p_project;
    effective_start := milestone.forecast_start_date::timestamp at time zone project_timezone;
    if milestone.position > 1 then
        select accepted_at into previous_acceptance from public.milestones
        where project_id = p_project and position = milestone.position - 1;
        if previous_acceptance is null then
            if effective_start <= p_now and exists (select 1 from public.agreements
                where (project_id, id) = (p_project, milestone.agreement_id) and schedule_mode = 'fixed') then
                update public.milestones set schedule_at_risk = true where (project_id, id) = (p_project, p_milestone);
            end if;
            return false;
        end if;
        effective_start := greatest(effective_start, previous_acceptance);
    end if;
    if effective_start > p_now then
        return false;
    end if;
    update public.milestones set state = 'in_progress', actual_started_at = effective_start, next_action_at = delivery_deadline_at
    where (project_id, id) = (p_project, p_milestone);
    perform app_private.notify_parties(p_project, 'start:' || p_milestone, 'Milestone started');
    return true;
end;
$$;

-- Both manual and automatic acceptance preserve the baseline and recompute only future relative dates.
create function app_private.accept_milestone(p_project uuid, p_milestone uuid, p_effective_at timestamptz)
returns void language plpgsql set search_path = '' as $$
declare
    milestone public.milestones;
    successor public.milestones;
    project_timezone text;
    mode text;
    cursor_day date;
    shift_day date;
    next_id uuid;
begin
    update public.milestones set state = 'accepted', accepted_at = p_effective_at,
        review_due_at = null, revision_due_at = null, next_action_at = null, reminder_at = null
    where (project_id, id) = (p_project, p_milestone) returning * into strict milestone;
    select timezone into strict project_timezone from public.projects where id = p_project;
    select schedule_mode into strict mode from public.agreements
    where (project_id, id) = (p_project, milestone.agreement_id);
    select id into next_id from public.milestones where project_id = p_project and position = milestone.position + 1;
    if next_id is null then
        update public.projects set state = 'completed', updated_at = clock_timestamp() where id = p_project;
        return;
    end if;

    cursor_day := greatest((p_effective_at at time zone project_timezone)::date,
        (milestone.delivery_deadline_at at time zone project_timezone)::date);
    for successor in select * from public.milestones where project_id = p_project and position > milestone.position
        and state = 'not_started' order by position
    loop
        shift_day := greatest(cursor_day, successor.forecast_start_date);
        if shift_day > successor.forecast_start_date and mode = 'relative' then
            update public.milestones set forecast_start_date = shift_day,
                delivery_deadline_at = (shift_day + successor.duration_days)::timestamp at time zone project_timezone,
                next_action_at = shift_day::timestamp at time zone project_timezone,
                reminder_at = greatest(shift_day::timestamp at time zone project_timezone,
                    ((shift_day + successor.duration_days)::timestamp at time zone project_timezone) - interval '24 hours'),
                schedule_generation = schedule_generation + 1,
                schedule_log = schedule_log || jsonb_build_object('from', successor.forecast_start_date,
                    'to', shift_day, 'reason', 'prerequisite_accepted_late', 'recorded_at', clock_timestamp())
            where (project_id, id) = (p_project, successor.id) returning * into successor;
            perform app_private.notify_parties(p_project,
                'schedule:' || successor.id || ':' || successor.schedule_generation, 'Milestone forecast shifted');
        elsif shift_day > successor.forecast_start_date and mode = 'fixed' then
            update public.milestones set schedule_at_risk = true where (project_id, id) = (p_project, successor.id);
        end if;
        cursor_day := shift_day + successor.duration_days;
    end loop;
    perform app_private.start_milestone(p_project, next_id, clock_timestamp());
end;
$$;


-- The backend verifies uploads in private Storage before committing the submission.
create function app_private.submit_milestone(
    p_project uuid, p_milestone uuid, p_actor uuid, p_note text, p_files jsonb
) returns uuid language plpgsql set search_path = '' as $$
declare
    milestone public.milestones;
    proposal public.agreements;
    submission_id uuid := gen_random_uuid();
    submitted_time timestamptz;
    review_due timestamptz;
    project_timezone text;
    artifacts jsonb;
begin
    select timezone into strict project_timezone from public.projects where id = p_project for update;
    if app_private.project_role(p_project, p_actor) <> 'freelancer' then
        raise exception 'Only the freelancer can submit milestone work' using errcode = '42501';
    end if;
    submitted_time := clock_timestamp();
    perform app_private.start_milestone(p_project, p_milestone, submitted_time);
    select * into strict milestone from public.milestones where (project_id, id) = (p_project, p_milestone);
    if milestone.state not in ('in_progress', 'revision_requested') then
        raise exception 'Milestone is not accepting submissions' using errcode = '23514';
    end if;
    if jsonb_typeof(p_files) is distinct from 'array' then
        raise exception 'Submission artifacts are required' using errcode = '23514';
    end if;
    if jsonb_array_length(p_files) = 0 or exists (
        select 1 from jsonb_to_recordset(p_files) as file(name text, object_key text, external_url text, sha256 text,
            content_type text, byte_count bigint)
        where nullif(btrim(file.name), '') is null or num_nonnulls(file.object_key, file.external_url) <> 1
           or (file.external_url is not null and (file.external_url !~ '^https?://[^[:space:]]+$'
                or num_nonnulls(file.sha256, file.content_type, file.byte_count) <> 0))
           or (file.object_key is not null and (not starts_with(file.object_key, p_project || '/')
                or coalesce(file.sha256, '') !~ '^[0-9a-f]{64}$' or nullif(btrim(file.content_type), '') is null
                or coalesce(file.byte_count, -1) < 0))
    ) or exists (
        select 1 from jsonb_array_elements_text(milestone.required_artifacts) as required(name)
        where not exists (select 1 from jsonb_array_elements(p_files) as file where file ->> 'name' = required.name)
    ) or exists (
        select 1 from jsonb_array_elements(p_files) as file
        cross join lateral jsonb_array_elements_text(coalesce(file -> 'criterion_keys', '[]')) as mapped(key)
        where not exists (select 1 from jsonb_array_elements(milestone.criteria) as criterion where criterion ->> 'key' = mapped.key)
    ) then
        raise exception 'Missing required files or invalid artifact metadata' using errcode = '23514';
    end if;

    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'name', item.file ->> 'name', 'object_key', item.file ->> 'object_key',
        'external_url', item.file ->> 'external_url', 'sha256', item.file ->> 'sha256',
        'content_type', item.file ->> 'content_type', 'byte_count', item.file -> 'byte_count',
        'criterion_keys', coalesce(item.file -> 'criterion_keys', '[]')
    )) order by item.position) into artifacts
    from jsonb_array_elements(p_files) with ordinality as item(file, position);

    select * into strict proposal from public.agreements where (project_id, id) = (p_project, milestone.agreement_id);
    review_due := ((submitted_time at time zone project_timezone) + make_interval(days => proposal.review_days))
        at time zone project_timezone;
    update public.milestones set state = 'submitted', review_due_at = review_due, revision_due_at = null,
        next_action_at = review_due,
        reminder_at = case when review_due - interval '24 hours' > submitted_time then review_due - interval '24 hours' end,
        submissions = submissions || jsonb_build_object(
            'id', submission_id, 'version', jsonb_array_length(submissions) + 1, 'submitted_by', p_actor,
            'note', coalesce(p_note, ''), 'submitted_at', submitted_time, 'delivery_deadline_at', milestone.delivery_deadline_at,
            'is_late', submitted_time >= milestone.delivery_deadline_at, 'files', artifacts,
            'review', jsonb_build_object('status', 'open', 'due_at', review_due))
    where (project_id, id) = (p_project, p_milestone);
    perform app_private.notify_parties(p_project, 'submit:' || submission_id,
        case when submitted_time >= milestone.delivery_deadline_at then 'Late milestone submission' else 'Milestone submitted' end);
    return submission_id;
end;
$$;

create function app_private.review_submission(
    p_project uuid, p_milestone uuid, p_submission uuid, p_actor uuid, p_action text,
    p_decisions jsonb default '{}', p_feedback text default null, p_partial_amount bigint default null
) returns text language plpgsql set search_path = '' as $$
declare
    milestone public.milestones;
    submission jsonb;
    review_path text[];
    review_time timestamptz;
    next_due timestamptz;
    project_timezone text;
    revision_window integer;
    outcome text;
    review jsonb;
begin
    select timezone into strict project_timezone from public.projects where id = p_project for update;
    if app_private.project_role(p_project, p_actor) <> 'client' then
        raise exception 'Only the client can review work' using errcode = '42501';
    end if;
    select * into strict milestone from public.milestones where (project_id, id) = (p_project, p_milestone);
    submission := milestone.submissions -> -1;
    review := submission -> 'review';
    review_path := array[(jsonb_array_length(milestone.submissions) - 1)::text, 'review'];
    review_time := clock_timestamp();
    if (submission ->> 'id')::uuid is distinct from p_submission or review ->> 'status' <> 'open'
       or milestone.state <> 'submitted' or review_time >= milestone.review_due_at then
        raise exception 'This submission is no longer open for review' using errcode = '40001';
    end if;
    if jsonb_typeof(p_decisions) is distinct from 'object' or exists (
        select 1 from jsonb_each_text(p_decisions) as decision(key, value)
        where value is null or value not in ('satisfied', 'defect') or not exists (
            select 1 from jsonb_array_elements(milestone.criteria) as criterion where criterion ->> 'key' = decision.key)
    ) then
        raise exception 'Invalid criterion decisions' using errcode = '23514';
    end if;

    if p_action = 'partial_proposal' then
        if p_partial_amount is null or p_partial_amount < 0 or p_partial_amount >= milestone.amount_minor
           or nullif(btrim(p_feedback), '') is null or review ? 'partial_proposal' then
            raise exception 'A partial proposal requires an amount and reason and can be recorded once per round' using errcode = '23514';
        end if;
        review := review || jsonb_build_object('partial_proposal', jsonb_build_object('amount_minor', p_partial_amount,
            'reason', p_feedback, 'proposed_by', p_actor, 'proposed_at', review_time));
        update public.milestones set submissions = jsonb_set(submissions, review_path, review)
        where (project_id, id) = (p_project, p_milestone);
        perform app_private.notify_parties(p_project, 'partial:' || p_submission, 'Client proposed partial acceptance', p_actor);
        return 'open';
    end if;

    if p_action = 'accept' then
        if exists (select 1 from jsonb_array_elements(milestone.criteria) as criterion
            where coalesce((criterion ->> 'mandatory')::boolean, true)
              and (p_decisions ->> (criterion ->> 'key')) is distinct from 'satisfied') then
            raise exception 'All mandatory criteria must be satisfied' using errcode = '23514';
        end if;
        outcome := 'accepted';
    elsif p_action in ('defect', 'discretionary') then
        if nullif(btrim(p_feedback), '') is null
           or (p_action = 'defect' and not exists (select 1 from jsonb_each_text(p_decisions) where value = 'defect'))
           or (p_action = 'discretionary' and milestone.revisions_used >= milestone.revision_allowance) then
            raise exception 'Revision must cite a defect or a remaining discretionary slot' using errcode = '23514';
        end if;
        select revision_days into strict revision_window from public.agreements
        where (project_id, id) = (p_project, milestone.agreement_id);
        next_due := ((review_time at time zone project_timezone) + make_interval(days => revision_window)) at time zone project_timezone;
        outcome := 'revision_requested';
    else
        raise exception 'Invalid review action' using errcode = '22023';
    end if;

    review := review || jsonb_build_object('status', outcome, 'decisions', p_decisions, 'reviewed_by', p_actor,
        'reviewed_at', review_time, 'feedback', p_feedback);
    if next_due is null then
        update public.milestones set submissions = jsonb_set(submissions, review_path, review)
        where (project_id, id) = (p_project, p_milestone);
        perform app_private.accept_milestone(p_project, p_milestone, review_time);
        perform app_private.notify_parties(p_project, 'accepted:' || p_submission, 'Client accepted the milestone');
    else
        review := review || jsonb_build_object('revision_kind', p_action, 'revision_due_at', next_due);
        update public.milestones set state = 'revision_requested', review_due_at = null, revision_due_at = next_due,
            next_action_at = next_due,
            reminder_at = case when next_due - interval '24 hours' > review_time then next_due - interval '24 hours' end,
            revisions_used = revisions_used + case when p_action = 'discretionary' then 1 else 0 end,
            submissions = jsonb_set(submissions, review_path, review)
        where (project_id, id) = (p_project, p_milestone);
        perform app_private.notify_parties(p_project, 'revision:' || p_submission, 'Client requested a revision', p_actor);
    end if;
    return outcome;
end;
$$;
