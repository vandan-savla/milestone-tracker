create or replace function app_private.process_project_deadlines(p_project uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
    proposal public.agreements;
    milestone public.milestones;
    checked_at timestamptz;
    submission jsonb;
    review_path text[];
    event_ref text;
    event_title text;
begin
    perform 1 from public.projects where id = p_project for update skip locked;
    if not found then
        return false;
    end if;
    checked_at := clock_timestamp();
    for proposal in select * from public.agreements where project_id = p_project and state = 'published' and (expires_at<=checked_at or proposal_reminder_at<=checked_at) loop
    if proposal.expires_at <= checked_at then
        update public.agreements set state = 'expired', state_changed_at = checked_at, proposal_reminder_at = null
        where (project_id, id) = (p_project, proposal.id);
        perform app_private.notify_parties(p_project, 'expired:' || proposal.id, 'Proposal expired');
    elsif proposal.proposal_reminder_at <= checked_at then
        update public.agreements set proposal_reminder_at = null where (project_id, id) = (p_project, proposal.id);
        perform app_private.notify_parties(p_project, 'sign-reminder:' || proposal.id, 'Proposal approval deadline approaching', null, true);
    end if;

    end loop;

    for milestone in select * from public.milestones
        where project_id = p_project and (next_action_at <= checked_at or reminder_at <= checked_at)
        order by position
    loop
        -- Earlier due actions in this transaction can shift or start a later milestone.
        select * into strict milestone from public.milestones where (project_id, id) = (p_project, milestone.id);
        submission := milestone.submissions -> -1;
        event_ref := case when milestone.state in ('submitted', 'revision_requested')
            then submission ->> 'id' else milestone.id || ':' || milestone.schedule_generation end;
        event_title := null;

        if milestone.next_action_at <= checked_at then
            case milestone.state
                when 'not_started' then
                    if not app_private.start_milestone(p_project, milestone.id, checked_at) then
                        update public.milestones set next_action_at = null, reminder_at = null
                        where (project_id, id) = (p_project, milestone.id);
                    end if;
                    continue;
                when 'in_progress' then
                    event_title := 'Delivery deadline passed';
                when 'submitted' then
                    select * into strict proposal from public.agreements
                    where (project_id, id) = (p_project, milestone.agreement_id);
                    review_path := array[(jsonb_array_length(milestone.submissions) - 1)::text, 'review'];
                    update public.milestones set submissions = jsonb_set(submissions, review_path,
                        (submission -> 'review') || jsonb_build_object(
                            'status', case when proposal.auto_accept then 'auto_accepted' else 'overdue' end,
                            'effective_at', milestone.review_due_at, 'processed_at', checked_at))
                    where (project_id, id) = (p_project, milestone.id);
                    if proposal.auto_accept then
                        perform app_private.accept_milestone(p_project, milestone.id, milestone.review_due_at);
                        perform app_private.notify_parties(p_project, 'auto-accepted:' || event_ref,
                            'Milestone accepted at the review deadline');
                        continue;
                    end if;
                    update public.milestones set state = 'review_overdue', review_due_at = null
                    where (project_id, id) = (p_project, milestone.id);
                    event_title := 'Review overdue';
                when 'revision_requested' then
                    event_title := 'Revision deadline passed';
                else null;
            end case;
            update public.milestones set next_action_at = null, reminder_at = null
            where (project_id, id) = (p_project, milestone.id);
            if event_title is not null then
                perform app_private.notify_parties(p_project, 'deadline:' || event_ref || ':' || milestone.state, event_title);
            end if;
        elsif milestone.reminder_at <= checked_at then
            event_title := case milestone.state
                when 'in_progress' then 'Delivery deadline approaching'
                when 'submitted' then 'Review deadline approaching'
                when 'revision_requested' then 'Revision deadline approaching' end;
            update public.milestones set reminder_at = null where (project_id, id) = (p_project, milestone.id);
            if event_title is not null then
                perform app_private.notify_parties(p_project, 'reminder:' || event_ref || ':' || milestone.state,
                    event_title, null, true);
            end if;
        end if;
    end loop;
    return true;
end;
$$;
