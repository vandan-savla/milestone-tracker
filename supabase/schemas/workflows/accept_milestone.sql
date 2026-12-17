create or replace function app_private.accept_milestone(p_project uuid, p_milestone uuid, p_effective_at timestamptz)
returns void language plpgsql set search_path = '' as $$
declare
    milestone public.milestones;
    project_timezone text;
    mode text;
    cursor_day date;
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
        update public.projects set state = 'completed', updated_at = clock_timestamp()
        where id = p_project and state = 'active'
          and not exists (select 1 from public.milestones
              where project_id = p_project and state <> 'accepted')
          and not exists (select 1 from public.agreements
              where project_id = p_project and id = any(plan_versions) and state <> 'executed');
        return;
    end if;

    cursor_day := greatest((p_effective_at at time zone project_timezone)::date,
        (milestone.delivery_deadline_at at time zone project_timezone)::date);
    perform app_private.schedule_followers(p_project,milestone.position,cursor_day,project_timezone,
        mode='relative','prerequisite_accepted_late');
    perform app_private.start_milestone(p_project, next_id, clock_timestamp());
end;
$$;
