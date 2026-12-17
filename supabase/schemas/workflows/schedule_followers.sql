-- Move only future forecasts. The signed baseline and completed deliveries remain immutable.
create or replace function app_private.schedule_followers(p_project uuid,p_position integer,cursor_day date,
    project_timezone text,p_relative boolean,p_reason text)
returns void language plpgsql set search_path='' as $$
declare
    successor public.milestones;
    shift_day date;
    relative_schedule boolean;
begin
    for successor in select * from public.milestones where project_id = p_project and position > p_position
        and state = 'not_started' order by position
    loop
        shift_day := greatest(cursor_day, successor.forecast_start_date);
        relative_schedule := p_relative or exists (
            select 1 from public.agreements where (project_id, id) = (p_project, successor.agreement_id)
              and schedule_mode = 'relative'
        );
        if shift_day > successor.forecast_start_date and relative_schedule then
            update public.milestones set forecast_start_date = shift_day,
                delivery_deadline_at = (shift_day + successor.duration_days)::timestamp at time zone project_timezone,
                next_action_at = shift_day::timestamp at time zone project_timezone,
                reminder_at = greatest(shift_day::timestamp at time zone project_timezone,
                    ((shift_day + successor.duration_days)::timestamp at time zone project_timezone) - interval '24 hours'),
                schedule_generation = schedule_generation + 1,
                schedule_log = schedule_log || jsonb_build_object('from', successor.forecast_start_date,
                    'to', shift_day, 'reason', p_reason, 'recorded_at', clock_timestamp())
            where (project_id, id) = (p_project, successor.id) returning * into successor;
            perform app_private.notify_parties(p_project,
                'schedule:' || successor.id || ':' || successor.schedule_generation, 'Milestone forecast shifted');
        elsif shift_day > successor.forecast_start_date and not relative_schedule then
            update public.milestones set schedule_at_risk = true where (project_id, id) = (p_project, successor.id);
        end if;
        cursor_day := shift_day + successor.duration_days;
    end loop;
end;
$$;
revoke all on function app_private.schedule_followers(uuid,integer,date,text,boolean,text) from public,anon,authenticated,service_role;
