-- Scan indexed due dates, then lock and recheck each project before changing it.
create function app_private.due_projects(p_limit integer default 25)
returns setof uuid language sql stable set search_path = '' as $$
    select project_id from (
        select project_id, expires_at as due from public.agreements
        where state = 'published' and expires_at <= statement_timestamp()
        union all select project_id, proposal_reminder_at from public.agreements
        where state = 'published' and proposal_reminder_at <= statement_timestamp()
        union all select project_id, next_action_at from public.milestones where next_action_at <= statement_timestamp()
        union all select project_id, reminder_at from public.milestones where reminder_at <= statement_timestamp()
    ) as candidates group by project_id order by min(due), project_id
    limit greatest(0, least(coalesce(p_limit, 25), 100));
$$;

create function app_private.process_project_deadlines(p_project uuid) returns boolean
language plpgsql set search_path = '' as $$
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
    select * into proposal from public.agreements where project_id = p_project and state = 'published';
    if proposal.expires_at <= checked_at then
        update public.agreements set state = 'expired', state_changed_at = checked_at, proposal_reminder_at = null
        where (project_id, id) = (p_project, proposal.id);
        perform app_private.notify_parties(p_project, 'expired:' || proposal.id, 'Proposal expired');
    elsif proposal.proposal_reminder_at <= checked_at then
        update public.agreements set proposal_reminder_at = null where (project_id, id) = (p_project, proposal.id);
        perform app_private.notify_parties(p_project, 'sign-reminder:' || proposal.id, 'Proposal approval deadline approaching', null, true);
    end if;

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

create function app_private.claim_pdf_work(p_limit integer default 25)
returns setof public.agreements language sql set search_path = '' as $$
    with ready as (
        select project_id, id from public.agreements
        where (pdf_state = 'pending' and pdf_retry_at <= statement_timestamp())
           or (pdf_state = 'rendering' and pdf_lease_until <= statement_timestamp())
        order by coalesce(pdf_retry_at, pdf_lease_until), project_id, id
        limit greatest(0, least(coalesce(p_limit, 25), 100)) for update skip locked
    ), updated as (
        update public.agreements as agreement
        set pdf_state = case when pdf_attempts < 5 then 'rendering' else 'failed' end,
            pdf_lease_token = case when pdf_attempts < 5 then gen_random_uuid() end,
            pdf_lease_until = case when pdf_attempts < 5 then clock_timestamp() + interval '5 minutes' end,
            pdf_attempts = least(pdf_attempts + 1, 5), pdf_retry_at = null,
            pdf_error_code = case when pdf_attempts >= 5 then 'lease_expired' end
        from ready where (agreement.project_id, agreement.id) = (ready.project_id, ready.id) returning agreement.*
    )
    select * from updated where pdf_state = 'rendering';
$$;

-- Use this deterministic, create-once Storage path. Never overwrite a PDF already stored there.
create function app_private.record_signed_pdf(
    p_project uuid, p_version uuid, p_token uuid, p_byte_count bigint, p_hash bytea, p_certificate text
) returns boolean language plpgsql set search_path = '' as $$
begin
    if p_byte_count is null or p_byte_count <= 0 or octet_length(p_hash) is distinct from 32
       or nullif(btrim(p_certificate), '') is null then
        raise exception 'Finalized PDF metadata required' using errcode = '23514';
    end if;
    update public.agreements set pdf_state = 'ready', pdf_lease_token = null, pdf_lease_until = null,
        pdf_metadata = jsonb_build_object('object_key', p_project || '/agreements/' || p_version || '.pdf',
            'byte_count', p_byte_count, 'sha256', encode(p_hash, 'hex'), 'certificate_fingerprint', p_certificate,
            'finalized_at', clock_timestamp())
    where (project_id, id) = (p_project, p_version) and pdf_state = 'rendering'
        and pdf_lease_token = p_token and pdf_lease_until > clock_timestamp();
    return found;
end;
$$;

create function app_private.fail_pdf_work(p_project uuid, p_version uuid, p_token uuid, p_error text, p_retry boolean)
returns boolean language plpgsql set search_path = '' as $$
begin
    update public.agreements set pdf_state = case when p_retry and pdf_attempts < 5 then 'pending' else 'failed' end,
        pdf_retry_at = case when p_retry and pdf_attempts < 5
            then clock_timestamp() + make_interval(secs => power(2, pdf_attempts)::integer) end,
        pdf_lease_token = null, pdf_lease_until = null, pdf_error_code = left(p_error, 80)
    where (project_id, id) = (p_project, p_version) and pdf_state = 'rendering'
        and pdf_lease_token = p_token and pdf_lease_until > clock_timestamp();
    return found;
end;
$$;

create function app_private.claim_email_work(p_limit integer default 25)
returns setof public.notifications language sql set search_path = '' as $$
    with ready as (
        select notice.id, case when notice.invite_id is not null then
            notice.invite_id = project.invite_id and project.invite_expires_at > statement_timestamp()
                and project.client_user_id is null
            else profile.user_id is not null and profile.deactivated_at is null
                and notice.recipient_user_id in (project.freelancer_user_id, project.client_user_id)
            end as eligible
        from public.notifications as notice join public.projects as project on project.id = notice.project_id
        left join public.profiles as profile on profile.user_id = notice.recipient_user_id
        where (notice.email_state = 'pending' and notice.email_retry_at <= statement_timestamp())
           or (notice.email_state = 'sending' and notice.email_lease_until <= statement_timestamp())
        order by coalesce(notice.email_retry_at, notice.email_lease_until), notice.id
        limit greatest(0, least(coalesce(p_limit, 25), 100)) for update of notice skip locked
    ), updated as (
        update public.notifications as notice
        set email_state = case when not coalesce(ready.eligible, false) then 'skipped'
            when email_attempts >= 5 then 'failed' else 'sending' end,
            email_lease_token = case when ready.eligible and email_attempts < 5 then gen_random_uuid() end,
            email_lease_until = case when ready.eligible and email_attempts < 5 then clock_timestamp() + interval '5 minutes' end,
            email_attempts = case when ready.eligible then least(email_attempts + 1, 5) else email_attempts end,
            email_retry_at = null,
            encrypted_invite_token = case when ready.eligible and email_attempts < 5 then encrypted_invite_token end,
            email_error_code = case when email_attempts >= 5 then 'lease_expired' end
        from ready where notice.id = ready.id returning notice.*
    )
    select * from updated where email_state = 'sending';
$$;

-- Workers should use the notification ID as their email provider's idempotency key.
create function app_private.finish_email_work(p_notice bigint, p_token uuid, p_outcome text, p_error text default null)
returns boolean language plpgsql set search_path = '' as $$
begin
    if p_outcome is null or p_outcome not in ('sent', 'retry', 'failed', 'skipped') then
        raise exception 'Unsupported email outcome' using errcode = '22023';
    end if;
    update public.notifications set email_state = case when p_outcome = 'retry' and email_attempts < 5 then 'pending'
        when p_outcome = 'retry' then 'failed' else p_outcome end,
        email_retry_at = case when p_outcome = 'retry' and email_attempts < 5
            then clock_timestamp() + make_interval(secs => power(2, email_attempts)::integer) end,
        encrypted_invite_token = case when p_outcome = 'retry' and email_attempts < 5 then encrypted_invite_token end,
        email_lease_token = null, email_lease_until = null, email_error_code = left(p_error, 80)
    where id = p_notice and email_state = 'sending' and email_lease_token = p_token and email_lease_until > clock_timestamp();
    return found;
end;
$$;
