-- Apply as the database owner in one transaction after 10_milestone_plans.sql.
alter table public.projects drop constraint projects_state_check;
alter table public.projects add constraint projects_state_check
    check (state in ('draft', 'active', 'completed', 'closed'));

alter table public.agreements drop constraint agreements_plan_position_check;
alter table public.agreements add constraint agreements_plan_position_check
    check (plan_position > 0);

\ir workflows/write_plan_slot.sql
\ir workflows/change_milestone_plan.sql
\ir workflows/publish_agreement.sql
\ir workflows/schedule_followers.sql
\ir workflows/accept_milestone.sql

-- The existing column-level grants allow direct Data API edits. Enforce the
-- same closed-state protection there while holding the updated row's lock.
create or replace function app_private.touch_project_details()
returns trigger language plpgsql set search_path = '' as $$
begin
    if old.state = 'closed' then
        raise exception 'Reopen the project before editing its details' using errcode = '55000';
    end if;
    new.updated_at := clock_timestamp();
    return new;
end;
$$;

create or replace function public.change_project_lifecycle(
    p_project uuid, p_action text, p_updated_at timestamptz
) returns text language plpgsql security definer set search_path = '' as $$
declare
    project public.projects;
    actor uuid := auth.uid();
    member_role text;
    next_state text;
    event_title text;
begin
    select * into strict project from public.projects where id = p_project for update;
    member_role := app_private.project_role(p_project, actor);
    if not app_private.has_verified_email(actor) then
        raise exception 'Verified user required' using errcode = '42501';
    end if;
    if p_action = 'reopen' and member_role <> 'freelancer' then
        raise exception 'Only the freelancer can reopen the project' using errcode = '42501';
    end if;
    if project.updated_at is distinct from p_updated_at then
        raise exception 'Project changed since it was loaded' using errcode = '40001';
    end if;
    if p_action = 'close' and project.state = 'completed' then
        next_state := 'closed';
        event_title := 'Project closed';
    elsif p_action = 'reopen' and project.state = 'closed' then
        next_state := 'completed';
        event_title := 'Project reopened';
    elsif p_action in ('close', 'reopen') then
        raise exception 'The project is not in the required state' using errcode = '55000';
    else
        raise exception 'Unknown project action' using errcode = '22023';
    end if;

    update public.projects set state = next_state, updated_at = clock_timestamp() where id = p_project;
    perform app_private.notify_parties(p_project, 'project-' || p_action || ':' || gen_random_uuid(), event_title, actor);
    return next_state;
end;
$$;

revoke all on function public.change_project_lifecycle(uuid, text, timestamptz) from public, anon;
grant execute on function public.change_project_lifecycle(uuid, text, timestamptz) to authenticated;
notify pgrst, 'reload schema';
