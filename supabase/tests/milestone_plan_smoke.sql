-- Run with psql -v ON_ERROR_STOP=1 on the seeded demo database. Every write rolls back.
begin;
do $test$
declare
 freelancer uuid := (select id from auth.users where email='demo.asha@example.com');
 client_id uuid := (select id from auth.users where email='demo.omar@example.com');
 outsider uuid := (select id from auth.users where email='demo.neil@example.com');
 project uuid;
 ids uuid[];
 replacement uuid;
 delivery uuid;
 submission uuid;
 remaining public.milestones;
 accepted_time timestamptz;
 completed_at timestamptz;
 closed_at timestamptz;
 extra uuid;
 fingerprint bytea;
 terms jsonb:=jsonb_build_object('title','Layout','deliverables','Approved preview','amount_minor',10000,'start_date',current_date-1,'duration_days',2);
begin
 if num_nonnulls(freelancer,client_id,outsider)<>3 then raise exception 'Seed the demo accounts first'; end if;
 perform set_config('request.jwt.claim.sub',freelancer::text,true);
 project:=public.create_milestone_project('{"title":"Plan workflow UAT"}',jsonb_build_array(terms,terms,terms));
 update public.projects set client_user_id=client_id where id=project returning plan_versions into ids;
 assert cardinality(ids)=3;
 assert (select total_amount_minor=30000 and state='draft' from public.projects where id=project);
 assert not exists(select 1 from public.milestones where project_id=project);
 perform public.change_milestone_plan(project,'send',ids);
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 begin perform public.change_milestone_plan(project,'approve',ids);raise exception 'Outsider approved';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',client_id::text,true);
 perform public.change_milestone_plan(project,'approve',ids[1:1]);
 perform public.change_milestone_plan(project,'approve',ids[1:1]);
 replacement:=public.change_milestone_plan(project,'revise',ids[2:2],terms||'{"amount_minor":15000}');
 begin perform public.change_milestone_plan(project,'approve',array[ids[3],ids[2]]);raise exception 'Accepted stale batch';exception when serialization_failure then null;end;
 assert (select state='published' from public.agreements where id=ids[3]);
 begin perform public.change_milestone_plan(project,'revise',ids[1:1],terms);raise exception 'Edited signed terms';exception when object_not_in_prerequisite_state then null;end;
 assert (select count(*)=1 from public.milestones where project_id=project);
 select id into strict delivery from public.milestones where project_id=project and position=1;
 submission:=app_private.submit_milestone(project,delivery,freelancer,'Preview','[{"name":"Preview","external_url":"https://example.com/preview","criterion_keys":["delivery"]}]');
 perform app_private.review_submission(project,delivery,submission,client_id,'accept','{"delivery":"satisfied"}',null,null);
 assert (select state='active' and total_amount_minor=35000 from public.projects where id=project);
 perform public.change_milestone_plan(project,'send',array[replacement]);
 perform public.change_milestone_plan(project,'approve',ids[3:3]);
 perform set_config('request.jwt.claim.sub',freelancer::text,true);
 perform public.change_milestone_plan(project,'approve',array[replacement]);
 assert (select count(*)=3 from public.milestones where project_id=project);
 assert (select state='accepted' and amount_minor=10000 from public.milestones where id=delivery);
 assert (select amount_minor=15000 from public.milestones where project_id=project and position=2);
 assert not exists(select 1 from public.milestones earlier join public.milestones later on later.project_id=earlier.project_id and later.position=earlier.position+1
   where earlier.project_id=project and later.forecast_start_date < earlier.forecast_start_date+earlier.duration_days);
 assert (select total_amount_minor=35000 from public.projects where id=project);
 for remaining in select * from public.milestones where project_id=project and position>1 order by position loop
   accepted_time:=greatest(remaining.delivery_deadline_at,clock_timestamp())+interval '1 hour';
   perform app_private.start_milestone(project,remaining.id,accepted_time);
   perform app_private.accept_milestone(project,remaining.id,accepted_time);
 end loop;
 assert (select state='completed' from public.projects where id=project);
 -- A client may add new work even after all accepted deliveries.
 perform set_config('request.jwt.claim.sub',client_id::text,true);
 select plan_versions,updated_at into ids,completed_at from public.projects where id=project;
 extra:=public.change_milestone_plan(project,'append',ids,terms);
 assert (select state='active' and total_amount_minor=45000 from public.projects where id=project);
 begin
   perform public.change_project_lifecycle(project,'close',completed_at);
   raise exception 'Closed using a stale project screen'; exception when serialization_failure then null;
 end;
 begin
   perform public.change_project_lifecycle(project,'close',(select updated_at from public.projects where id=project));
   raise exception 'Closed with a pending milestone'; exception when object_not_in_prerequisite_state then null;
 end;
 perform public.change_milestone_plan(project,'send',array[extra]);
 perform set_config('request.jwt.claim.sub',freelancer::text,true);
 perform public.change_milestone_plan(project,'approve',array[extra]);
 select * into strict remaining from public.milestones where project_id=project and position=4;
 accepted_time:=greatest(remaining.delivery_deadline_at,clock_timestamp())+interval '1 hour';
 perform app_private.start_milestone(project,remaining.id,accepted_time);
 perform app_private.accept_milestone(project,remaining.id,accepted_time);
 select updated_at into completed_at from public.projects where id=project and state='completed';

 perform set_config('request.jwt.claim.sub',client_id::text,true);
 assert public.change_project_lifecycle(project,'close',completed_at)='closed';
 select updated_at,plan_versions into closed_at,ids from public.projects where id=project;
 begin
   perform public.change_project_lifecycle(project,'reopen',closed_at);
   raise exception 'Client reopened project'; exception when insufficient_privilege then null;
 end;
 begin
   perform public.change_milestone_plan(project,'append',ids,terms);
   raise exception 'Added to closed project'; exception when object_not_in_prerequisite_state then null;
 end;
 perform set_config('request.jwt.claim.sub',freelancer::text,true);
 begin
   update public.projects set title='Should be locked' where id=project;
   raise exception 'Edited closed project'; exception when object_not_in_prerequisite_state then null;
 end;
 assert public.change_project_lifecycle(project,'reopen',closed_at)='completed';
 begin
   perform public.change_project_lifecycle(project,'close',completed_at);
   raise exception 'Replayed close after reopen'; exception when serialization_failure then null;
 end;
 perform public.change_milestone_plan(project,'append',ids,terms);
 assert (select state='active' and total_amount_minor=55000 from public.projects where id=project);
 assert (select count(*)=4 from public.milestones where project_id=project and state='accepted');

 project:=public.create_milestone_project('{"title":"Bulk approval UAT"}',jsonb_build_array(terms,terms,terms));
 update public.projects set client_user_id=client_id where id=project returning plan_versions into ids;
 perform public.change_milestone_plan(project,'send',ids);
 perform set_config('request.jwt.claim.sub',client_id::text,true);
 perform public.change_milestone_plan(project,'approve',ids);
 assert (select count(*)=3 from public.milestones where project_id=project);

 -- Existing whole-project contracts can take additional independently approved work.
 insert into public.projects(freelancer_user_id,client_user_id,title)
 values(freelancer,client_id,'Legacy extension UAT') returning id into project;
 replacement:=app_private.save_agreement_draft(project,freelancer,
    jsonb_build_object('scope','Legacy scope','milestones',jsonb_build_array(terms||'{"criteria":[]}')),
    current_date-1,clock_timestamp()+interval '1 day');
 fingerprint:=app_private.publish_agreement(project,replacement,freelancer);
 perform app_private.approve_agreement(project,replacement,fingerprint,freelancer);
 perform app_private.approve_agreement(project,replacement,fingerprint,client_id);
 extra:=public.change_milestone_plan(project,'append','{}'::uuid[],terms);
 assert (select plan_position=2 from public.agreements where id=extra and project_id=project);
 perform public.change_milestone_plan(project,'send',array[extra]);
 perform set_config('request.jwt.claim.sub',freelancer::text,true);
 perform public.change_milestone_plan(project,'approve',array[extra]);
 assert (select count(*)=2 from public.milestones where project_id=project);
 assert (select total_amount_minor=20000 from public.projects where id=project);
 assert (select state='executed' from public.agreements where project_id=project and id=replacement);
end;
$test$;
rollback;
