\set ON_ERROR_STOP on
-- Run against a test database as an admin able to SET ROLE. All fixtures roll back.
begin;
set local time zone 'America/Los_Angeles';

insert into auth.users (id, email, email_confirmed_at) values
    ('edb00000-0000-0000-0000-000000000001', 'freelancer@example.invalid', now()),
    ('edb00000-0000-0000-0000-000000000002', 'client@example.invalid', now()),
    ('edb00000-0000-0000-0000-000000000003', 'outsider@example.invalid', now());

set local role milestone_backend;
do $$
declare
    freelancer constant uuid := 'edb00000-0000-0000-0000-000000000001';
    client constant uuid := 'edb00000-0000-0000-0000-000000000002';
    outsider constant uuid := 'edb00000-0000-0000-0000-000000000003';
    original public.agreements;
    project uuid;
    other_project uuid;
    old_version uuid;
    version_id uuid;
    old_hash bytea;
    version_hash bytea;
    milestone public.milestones;
    first_submission uuid;
    second_submission uuid;
    digest bytea;
    expired_digest constant bytea := sha256('expired-test'::bytea);
    contract_day date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
    terms constant jsonb := '{
        "scope":"Build checkout","exclusions":["Native app"],"milestones":[{
            "title":"Store","deliverables":"A working checkout","amount_minor":100000,
            "duration_days":2,"revision_allowance":1,"required_artifacts":["Demo"],
            "criteria":[{"key":"checkout","description":"Checkout records the order","mandatory":true}]
        },{
            "title":"Handoff","deliverables":"Deployment documentation","amount_minor":50000,
            "duration_days":2,"criteria":[]
        }]
    }';
    artifact constant jsonb := '[{"name":"Demo","external_url":"https://example.invalid/demo","criterion_keys":["checkout"]}]';
begin
    insert into public.profiles (user_id, display_name)
    values (freelancer, 'Freelancer'), (client, 'Client'), (outsider, 'Outsider');

    insert into public.projects (freelancer_user_id, title, details)
    values (freelancer, 'Initial project', '{"website":{"platform":"Next.js","features":["checkout"]}}')
    returning id into project;
    insert into public.projects (freelancer_user_id, title)
    values (client, 'Client as freelancer') returning id into other_project;
    insert into public.projects (freelancer_user_id, title) values (outsider, 'Unrelated project');

    select sha256(convert_to(id::text, 'UTF8')) into strict digest
    from app_private.issue_project_invite(project, freelancer, 'client@example.invalid');
    begin
        perform app_private.redeem_project_invite(digest, outsider);
        raise exception 'Wrong recipient redeemed an invitation';
    exception when insufficient_privilege then null;
    end;
    if app_private.redeem_project_invite(digest, client) is distinct from project
       or app_private.redeem_project_invite(digest, client) is distinct from project then
        raise exception 'Invitation redemption or retry failed';
    end if;

    update public.projects set invite_id = gen_random_uuid(), invite_email = 'outsider@example.invalid',
        invite_digest = expired_digest, invite_expires_at = clock_timestamp() - interval '1 day'
    where id = other_project;
    begin
        perform app_private.redeem_project_invite(expired_digest, outsider);
        raise exception 'Expired invite was accepted';
    exception when insufficient_privilege then null;
    end;
    if app_private.project_role(project, client) <> 'client' or app_private.project_role(other_project, client) <> 'freelancer' then
        raise exception 'User roles leaked between projects';
    end if;

    old_version := app_private.save_agreement_draft(project, freelancer, terms, contract_day, now() + interval '1 day');
    old_hash := app_private.publish_agreement(project, old_version, freelancer);
    if app_private.approve_agreement(project, old_version, old_hash, client) <> 'published' then
        raise exception 'A single consent executed a contract';
    end if;

    version_id := app_private.save_agreement_draft(project, client, terms, contract_day, now() + interval '1 day');
    version_hash := app_private.publish_agreement(project, version_id, client);
    begin
        perform app_private.approve_agreement(project, old_version, old_hash, freelancer);
        raise exception 'Stale agreement version accepted';
    exception when serialization_failure then null;
    end;
    begin
        update public.agreements set terms = '{}' where (project_id, id) = (project, version_id);
        raise exception 'Published terms could be changed';
    exception when check_violation then null;
    end;
    select * into strict original from public.agreements where (project_id, id) = (project, old_version);
    if original.state <> 'superseded' or original.client_consent is null then
        raise exception 'Superseded consent history was lost';
    end if;

    if app_private.approve_agreement(project, version_id, version_hash, freelancer) <> 'published'
       or app_private.approve_agreement(project, version_id, version_hash, client) <> 'executed'
       or app_private.approve_agreement(project, version_id, version_hash, client) <> 'executed' then
        raise exception 'Independent approvals or retry failed';
    end if;
    if (select count(*) from public.agreements where project_id = project and pdf_state = 'pending') <> 1 then
        raise exception 'Expected exactly one pending signed PDF';
    end if;

    select * into strict milestone from public.milestones where project_id = project and position = 1;
    if milestone.forecast_start_date <> contract_day or
        milestone.delivery_deadline_at <> ((contract_day + 2)::timestamp at time zone 'Asia/Kolkata') then
        raise exception 'Deadline ignores the signed schedule or timezone';
    end if;

    begin
        perform app_private.submit_milestone(project, milestone.id, freelancer, 'Invalid', '[]');
        raise exception 'Incomplete upload started a review';
    exception when check_violation then null;
    end;
    first_submission := app_private.submit_milestone(project, milestone.id, freelancer, 'First delivery', artifact);

    begin
        perform app_private.submit_milestone(project, milestone.id, freelancer, 'Silent replacement', artifact);
        raise exception 'Open submission was silently replaced';
    exception when check_violation then null;
    end;
    begin
        perform app_private.review_submission(project, milestone.id, first_submission, client, 'accept');
        raise exception 'Accepted work with an unsatisfied mandatory criterion';
    exception when check_violation then null;
    end;
    begin
        update public.milestones set submissions = jsonb_set(submissions, '{0,files}', '[]')
        where (project_id, id) = (project, milestone.id);
        raise exception 'Existing submission accepted new evidence';
    exception when check_violation then null;
    end;

    perform app_private.review_submission(project, milestone.id, first_submission, client, 'defect',
        '{"checkout":"defect"}', 'Checkout does not record an order');
    second_submission := app_private.submit_milestone(project, milestone.id, freelancer, 'Fixed delivery', artifact);
    if app_private.review_submission(project, milestone.id, second_submission, client, 'accept', '{"checkout":"satisfied"}') <> 'accepted' then
        raise exception 'Corrected submission could not be accepted';
    end if;
    select * into strict milestone from public.milestones where (project_id, id) = (project, milestone.id);
    if jsonb_array_length(milestone.submissions) <> 2
       or milestone.submissions #>> '{0,review,status}' <> 'revision_requested'
       or milestone.submissions #>> '{0,review,decisions,checkout}' <> 'defect'
       or milestone.submissions #>> '{0,files,0,external_url}' <> 'https://example.invalid/demo'
       or milestone.submissions #>> '{1,review,status}' <> 'accepted'
       or milestone.revisions_used <> 0 then
        raise exception 'Revision history or evidence was lost, or a defect used a discretionary slot';
    end if;

    perform app_private.save_agreement_draft(other_project, client, terms, contract_day, now() + interval '1 day');
end;
$$;

do $$
declare
    document public.agreements;
    notice public.notifications;
begin
    select * into strict document from app_private.claim_pdf_work();
    if app_private.record_signed_pdf(document.project_id, document.id, gen_random_uuid(), 200, sha256('test'::bytea), 'test-certificate')
       or not app_private.record_signed_pdf(document.project_id, document.id, document.pdf_lease_token, 200, sha256('test'::bytea), 'test-certificate')
       or app_private.record_signed_pdf(document.project_id, document.id, document.pdf_lease_token, 200, sha256('test'::bytea), 'test-certificate') then
        raise exception 'PDF lease did not finalize exactly once';
    end if;
    if not exists (select 1 from public.agreements where id = document.id and pdf_state = 'ready'
        and pdf_metadata ->> 'sha256' = encode(sha256('test'::bytea), 'hex')) then
        raise exception 'Signed file metadata missing';
    end if;
    if exists (select 1 from public.notifications where invite_id is not null and encrypted_invite_token is not null) then
        raise exception 'An accepted invitation left a token ready for delivery';
    end if;
    select * into strict notice from app_private.claim_email_work(1);
    if app_private.finish_email_work(notice.id, gen_random_uuid(), 'sent')
       or not app_private.finish_email_work(notice.id, notice.email_lease_token, 'retry')
       or app_private.finish_email_work(notice.id, notice.email_lease_token, 'sent') then
        raise exception 'Email work did not release its lease on retry';
    end if;
end;
$$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'edb00000-0000-0000-0000-000000000001';
do $$
begin
    if (select array_agg(title) from public.projects) is distinct from array['Initial project']
       or (select count(id) from public.agreements) <> 2
       or (select details #>> '{website,platform}' from public.projects) is distinct from 'Next.js' then
        raise exception 'Project, agreement, or file isolation failed';
    end if;
    begin
        update public.projects set client_user_id = null;
        raise exception 'Direct project role change was allowed';
    exception when insufficient_privilege then null;
    end;
    begin
        perform invite_digest from public.projects;
        raise exception 'Private invitation fields are exposed';
    exception when insufficient_privilege then null;
    end;
    begin
        perform encrypted_invite_token from public.notifications;
        raise exception 'Private email fields are exposed';
    exception when insufficient_privilege then null;
    end;
    begin
        perform pdf_lease_token from public.agreements;
        raise exception 'Private document lease fields are exposed';
    exception when insufficient_privilege then null;
    end;
    update public.profiles set email_reminders = false;
    update public.notifications set read_at = clock_timestamp() where read_at is null;
    if (select total_amount_minor from public.projects where title = 'Initial project') is distinct from 150000
       or exists (select 1 from public.projects where title = 'Unrelated project') then
        raise exception 'Project total is incorrect or reveals a project outside the user membership';
    end if;
end;
$$;

set local request.jwt.claim.sub = 'edb00000-0000-0000-0000-000000000002';
do $$
begin
    if (select count(*) from public.projects) <> 2
       or not exists (select 1 from public.agreements where state = 'draft') then
        raise exception 'User could not see both memberships and their own draft';
    end if;
    if (select total_amount_minor from public.projects where title = 'Client as freelancer') is distinct from 0
       or (select total_amount_minor from public.projects where title = 'Initial project') is distinct from 150000 then
        raise exception 'The project total changed across members or included an unexecuted draft';
    end if;
end;
$$;

reset role;
do $$
declare
    total integer;
    protected integer;
begin
    select count(*), count(*) filter (where relrowsecurity) into total, protected
    from pg_class as relation join pg_namespace as namespace on namespace.oid = relation.relnamespace
    where nspname in ('public', 'app_private') and relkind = 'r';
    if (total, protected) <> (5, 5) then
        raise exception 'Expected five application tables with RLS, got % with % protected', total, protected;
    end if;
end;
$$;

set local role milestone_backend;
do $$
declare
    freelancer constant uuid := 'edb00000-0000-0000-0000-000000000001';
    client constant uuid := 'edb00000-0000-0000-0000-000000000002';
    terms constant jsonb := '{"scope":"Demo","milestones":[{"title":"Demo","deliverables":"Demo",
        "duration_days":1,"amount_minor":500,"criteria":[]}]}';
    project uuid;
    version_id uuid;
    milestone_id uuid;
    snapshot_hash bytea;
    deadline timestamptz;
    automatically boolean;
    expected_state text;
begin
    foreach automatically in array array[false, true] loop
        insert into public.projects (freelancer_user_id, title)
        values (freelancer, 'Deadline scenario') returning id into project;
        update public.projects set client_user_id = client where id = project;
        version_id := app_private.save_agreement_draft(project, freelancer, terms,
            (clock_timestamp() at time zone 'Asia/Kolkata')::date, now() + interval '1 day', p_auto_accept => automatically);
        snapshot_hash := app_private.publish_agreement(project, version_id, freelancer);
        perform app_private.approve_agreement(project, version_id, snapshot_hash, freelancer);
        perform app_private.approve_agreement(project, version_id, snapshot_hash, client);
        select id into strict milestone_id from public.milestones where project_id = project;
        perform app_private.submit_milestone(project, milestone_id, freelancer, 'Done',
            '[{"name":"Demo","external_url":"https://example.invalid/demo"}]');

        -- Advance the stored deadline for this fixture to exercise catch-up without waiting a week.
        deadline := clock_timestamp();
        update public.milestones set next_action_at = deadline, review_due_at = deadline
        where (project_id, id) = (project, milestone_id);
        perform app_private.process_project_deadlines(project);
        perform app_private.process_project_deadlines(project);

        expected_state := case when automatically then 'accepted' else 'review_overdue' end;
        if (select state from public.milestones where id = milestone_id) is distinct from expected_state
           or (select count(*) from public.notifications where project_id = project
               and title in ('Milestone accepted at the review deadline', 'Review overdue')) <> 2 then
            raise exception 'Review deadline worker applied an incorrect or duplicate outcome';
        end if;
    end loop;
end;
$$;

rollback;
