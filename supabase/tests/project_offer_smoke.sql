\set ON_ERROR_STOP on
begin;

do $test$
declare
    client_id uuid := (select id from auth.users where email='demo.omar@example.com');
    freelancer uuid := (select id from auth.users where email='demo.asha@example.com');
    outsider uuid := (select id from auth.users where email='demo.neil@example.com');
    project uuid;
    invite uuid;
    token bytea;
    ids uuid[];
    counter_id uuid;
    offer jsonb := jsonb_build_object('title','Checkout prototype','deliverables','Working checkout',
        'amount_minor',50000,'start_date',current_date+1,'duration_days',5,'acceptance_criteria',
        '["Checkout works on mobile"]'::jsonb,'proposal_note','Please use the existing brand','revision_allowance',1,'review_days',5);
begin
    assert num_nonnulls(client_id,freelancer,outsider)=3;
    perform set_config('request.jwt.claim.sub',client_id::text,true);
    project:=public.create_milestone_project('{"title":"Client-created offer UAT","role":"client","sendProposal":true}',
        jsonb_build_array(offer,offer||'{"title":"Deployment guide"}'));
    select plan_versions into ids from public.projects where id=project and created_by=client_id
        and client_user_id=client_id and freelancer_user_id is null;
    assert cardinality(ids)=2;
    assert (select count(*)=2 from public.agreements where project_id=project and state='published'
        and client_consent is not null and freelancer_consent is null);
    assert not exists(select 1 from public.milestones where project_id=project);

    select id into invite from app_private.issue_project_invite(project,client_id,'demo.asha@example.com');
    token:=sha256(convert_to(invite::text,'UTF8'));
    begin
        perform app_private.redeem_project_invite(token,outsider);
        raise exception 'Wrong recipient joined'; exception when insufficient_privilege then null;
    end;
    assert app_private.redeem_project_invite(token,freelancer)=project;
    assert app_private.redeem_project_invite(token,freelancer)=project;
    assert (select freelancer_user_id=freelancer and client_user_id=client_id and created_by=client_id from public.projects where id=project);

    perform set_config('request.jwt.claim.sub',freelancer::text,true);
    perform public.change_milestone_plan(project,'approve',ids[1:1]);
    assert (select state='executed' from public.agreements where project_id=project and id=ids[1]);
    assert (select count(*)=1 from public.milestones where project_id=project);
    counter_id:=public.change_milestone_plan(project,'counter',ids[2:2],
        offer||'{"title":"Deployment guide","proposal_note":"Include rollback steps","amount_minor":65000}');
    assert (select state='superseded' from public.agreements where project_id=project and id=ids[2]);
    assert (select state='published' and freelancer_consent is not null and client_consent is null
        and terms->>'proposal_note'='Include rollback steps' from public.agreements where project_id=project and id=counter_id);

    perform set_config('request.jwt.claim.sub',client_id::text,true);
    begin
        perform public.change_milestone_plan(project,'approve',ids[2:2]);
        raise exception 'Stale version approved'; exception when serialization_failure then null;
    end;
    perform public.change_milestone_plan(project,'approve',array[counter_id]);
    perform public.change_milestone_plan(project,'approve',array[counter_id]);
    assert (select count(*)=2 from public.milestones where project_id=project);
    assert (select amount_minor=65000 and revision_allowance=1 and criteria->0->>'description'='Checkout works on mobile'
        from public.milestones where project_id=project and position=2);
    assert (select total_amount_minor=115000 from public.projects where id=project);
end;
$test$;

rollback;
