\set ON_ERROR_STOP on
begin;
do $smoke$
declare
    freelancer uuid := (select id from auth.users where email='demo.asha@example.com');
    client_id uuid := (select id from auth.users where email='demo.omar@example.com');
    project uuid;
    original uuid;
    revised uuid;
    current_update timestamptz;
    terms jsonb := jsonb_build_object('title','Deliverable','deliverables','Preview',
        'amount_minor',10000,'start_date',current_date,'duration_days',1);
begin
    assert num_nonnulls(freelancer,client_id)=2;
    assert not has_function_privilege('authenticated','public.delete_test_project(uuid,uuid,timestamptz)','execute');
    assert not has_function_privilege('anon','public.delete_test_project(uuid,uuid,timestamptz)','execute');
    assert not has_table_privilege('authenticated','public.projects','delete');
    perform set_config('request.jwt.claim.sub',freelancer::text,true);
    project := public.create_milestone_project('{"title":"Delete test fixture","sendProposal":true}',jsonb_build_array(terms));
    update public.projects set client_user_id=client_id where id=project returning plan_versions[1] into original;

    perform set_config('request.jwt.claim.sub',client_id::text,true);
    revised := public.change_milestone_plan(project,'counter',array[original],terms||'{"amount_minor":12000}');
    perform set_config('request.jwt.claim.sub',freelancer::text,true);
    perform public.change_milestone_plan(project,'approve',array[revised]);
    assert exists (select 1 from public.milestones where project_id=project);
    assert exists (select 1 from public.notifications where project_id=project);
    select updated_at into current_update from public.projects where id=project;

    begin
        delete from public.agreements where (project_id,id)=(project,revised);
        raise exception 'A standalone delete removed signed terms'; exception when check_violation then null;
    end;
    begin
        perform public.delete_test_project(project,client_id,current_update);
        raise exception 'The participant deleted the creator’s project'; exception when insufficient_privilege then null;
    end;
    begin
        perform public.delete_test_project(project,freelancer,current_update - interval '1 second');
        raise exception 'A stale view deleted a changed project'; exception when serialization_failure then null;
    end;

    assert public.delete_test_project(project,freelancer,current_update)=project;
    assert not exists (select 1 from public.projects where id=project);
    assert not exists (select 1 from public.agreements where project_id=project);
    assert not exists (select 1 from public.milestones where project_id=project);
    assert not exists (select 1 from public.notifications where project_id=project);
    assert (select count(*)=2 from public.profiles where user_id in (freelancer,client_id));
end;
$smoke$;
rollback;
