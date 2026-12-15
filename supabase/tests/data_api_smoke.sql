\set ON_ERROR_STOP on
begin;

do $$
begin
    if (select count(*) from pg_proc as proc join pg_namespace as schema on schema.oid = proc.pronamespace
        where schema.nspname = 'public' and left(proc.proname, 4) = 'api_') <> 15
       or exists (select 1 from pg_proc as proc join pg_namespace as schema on schema.oid = proc.pronamespace
        where schema.nspname = 'public' and left(proc.proname, 4) = 'api_'
          and (proc.prosecdef or has_function_privilege('anon', proc.oid, 'EXECUTE')
            or has_function_privilege('authenticated', proc.oid, 'EXECUTE')
            or not has_function_privilege('service_role', proc.oid, 'EXECUTE')))
       or has_column_privilege('service_role', 'public.projects', 'invite_digest', 'SELECT') then
        raise exception 'RPC grants allow access outside the server-only commands';
    end if;
end;
$$;

insert into auth.users (id, email, email_confirmed_at) values
    ('edb00000-0000-4000-8000-000000000011', 'rpc-freelancer@example.invalid', now()),
    ('edb00000-0000-4000-8000-000000000012', 'rpc-client@example.invalid', now()),
    ('edb00000-0000-4000-8000-000000000013', 'rpc-outsider@example.invalid', now()),
    ('edb00000-0000-4000-8000-000000000014', 'rpc-unconfirmed@example.invalid', null);

set local role authenticated;
set local request.jwt.claim.sub = 'edb00000-0000-4000-8000-000000000014';
do $$
begin
    insert into public.profiles (user_id, display_name) values (auth.uid(), 'Unconfirmed');
    raise exception 'Unconfirmed user created a profile';
exception when insufficient_privilege then null;
end;
$$;

set local request.jwt.claim.sub = 'edb00000-0000-4000-8000-000000000011';
insert into public.profiles (user_id, display_name) values (auth.uid(), 'Freelancer');
do $$
declare
    project uuid;
begin
    insert into public.projects (freelancer_user_id, title) values (auth.uid(), 'RPC project') returning id into project;
    if (select total_amount_minor from public.projects where id = project) is distinct from 0 then
        raise exception 'A project without milestones must have a zero total';
    end if;
    update public.projects set title = 'Updated project', details = '{"stack":["Next.js"]}' where id = project;
    if not found then raise exception 'Freelancer could not edit their project'; end if;
    perform set_config('test.sdk_project', project::text, true);
    begin
        update public.projects set total_amount_minor = 123 where id = project;
        raise exception 'Authenticated user could overwrite the project total';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.projects (freelancer_user_id, title) values (auth.uid(), 'Invalid zone');
        update public.projects set timezone = 'Invalid/Zone' where title = 'Invalid zone';
        raise exception 'Authenticated user edited a protected column';
    exception when insufficient_privilege then null;
    end;
end;
$$;

set local request.jwt.claim.sub = 'edb00000-0000-4000-8000-000000000012';
insert into public.profiles (user_id, display_name) values (auth.uid(), 'Client');
set local request.jwt.claim.sub = 'edb00000-0000-4000-8000-000000000013';
insert into public.profiles (user_id, display_name) values (auth.uid(), 'Outsider');
do $$
begin
    update public.projects set title = 'Unauthorized' where id = current_setting('test.sdk_project')::uuid;
    if found then raise exception 'Unrelated user could edit the project'; end if;
    insert into public.projects (freelancer_user_id, title)
    values ('edb00000-0000-4000-8000-000000000011', 'Unauthorized');
    raise exception 'Unrelated user created a project for someone else';
exception when insufficient_privilege then null;
end;
$$;

set local role service_role;
do $$
declare
    freelancer constant uuid := 'edb00000-0000-4000-8000-000000000011';
    client constant uuid := 'edb00000-0000-4000-8000-000000000012';
    outsider constant uuid := 'edb00000-0000-4000-8000-000000000013';
    project uuid := current_setting('test.sdk_project')::uuid;
    proposal uuid;
    hash text;
    digest text;
    terms jsonb := '{"scope":"Demo","milestones":[{"title":"Demo","deliverables":"Working demo","amount_minor":100,"duration_days":1,"criteria":[]}]}';
begin
    select encode(sha256(convert_to(id::text, 'UTF8')), 'hex') into strict digest
    from public.api_issue_project_invite(project, freelancer, 'rpc-client@example.invalid');
    begin
        perform public.api_redeem_project_invite(digest, outsider);
        raise exception 'An unrelated user redeemed the invitation';
    exception when insufficient_privilege then null;
    end;
    if public.api_redeem_project_invite(digest, client) is distinct from project then
        raise exception 'The invited client could not redeem';
    end if;

    proposal := public.api_save_agreement_draft(project, freelancer, terms, (now() at time zone 'Asia/Kolkata')::date,
        now() + interval '1 day', 'relative', 7, 3, false, null);
    hash := public.api_publish_agreement(project, proposal, freelancer);
    if hash !~ '^[a-f0-9]{64}$'
       or public.api_approve_agreement(project, proposal, hash, freelancer) <> 'published'
       or public.api_approve_agreement(project, proposal, hash, client) <> 'executed' then
        raise exception 'Agreement version did not execute exactly after both approvals';
    end if;
    if not exists (select 1 from public.api_due_projects() where project_id = project)
       or not public.api_process_project_deadlines(project) then
        raise exception 'Deadline RPCs did not accept the due project';
    end if;
end;
$$;

do $$
declare
    document record;
    notice record;
begin
    select * into notice from public.api_claim_email_work();
    if notice.id is null or notice.recipient_user_id is null
       or public.api_finish_email_work(notice.id, gen_random_uuid(), 'sent', null)
       or not public.api_finish_email_work(notice.id, notice.email_lease_token, 'sent', null) then
        raise exception 'Email worker could not read and finish a leased notification';
    end if;

    select * into strict document from public.api_claim_pdf_work();
    if document.content_hash !~ '^[0-9a-f]{64}$' or document.client_consent ->> 'name' <> 'Client'
       or public.api_record_signed_pdf(document.project_id, document.id, gen_random_uuid(), 100, document.content_hash, 'fingerprint')
       or not public.api_record_signed_pdf(document.project_id, document.id, document.pdf_lease_token, 100, document.content_hash, 'fingerprint')
       or public.api_fail_pdf_work(document.project_id, document.id, document.pdf_lease_token, 'too_late') then
        raise exception 'PDF worker could not finalize the leased agreement exactly once';
    end if;
end;
$$;
reset role;
do $$
declare
    project uuid := current_setting('test.sdk_project')::uuid;
begin
    if (select total_amount_minor from public.projects where id = project) is distinct from 100 then
        raise exception 'Executed agreement did not persist the milestone amount on the project';
    end if;
    begin
        update public.milestones set amount_minor = 175 where project_id = project;
        raise exception 'A signed milestone amount could be rewritten';
    exception when check_violation then null;
    end;
    delete from public.milestones where project_id = project;
    if (select total_amount_minor from public.projects where id = project) is distinct from 0 then
        raise exception 'Milestone removal did not update the stored project total';
    end if;
end;
$$;

rollback;
