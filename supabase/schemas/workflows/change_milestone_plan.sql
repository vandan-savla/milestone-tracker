-- The project row is already locked by the caller.
create or replace function app_private.send_plan_offer(p_project uuid,p_version uuid,p_actor uuid)
returns void language plpgsql set search_path='' as $$
declare
    fingerprint bytea;
begin
    update public.agreements set expires_at=clock_timestamp()+interval '7 days'
      where (project_id,id)=(p_project,p_version) and state='draft' and authored_by=p_actor;
    fingerprint:=app_private.publish_agreement(p_project,p_version,p_actor);
    perform app_private.approve_agreement(p_project,p_version,fingerprint,p_actor);
end;
$$;
revoke all on function app_private.send_plan_offer(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.change_milestone_plan(p_project uuid,p_action text,p_versions uuid[],p_terms jsonb default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
    project public.projects;
    actor uuid := auth.uid();
    member_role text;
    version_id uuid;
    proposal public.agreements;
    slot integer;
    new_version uuid;
begin
    select * into strict project from public.projects where id=p_project for update;
    member_role := app_private.project_role(p_project,actor);
    if not app_private.has_verified_email(actor) then raise exception 'Verified user required' using errcode='42501'; end if;
    if project.state='closed' then
        raise exception 'Reopen the project before editing the milestone plan' using errcode='55000';
    end if;
    if p_action in ('append','propose') then
        if project.state='draft' and cardinality(project.plan_versions)=0 and
           exists(select 1 from public.agreements where project_id=p_project and plan_position is null) then
          raise exception 'Finish the original agreement before adding separate milestones' using errcode='55000';
        end if;
        if project.plan_versions is distinct from p_versions then raise exception 'Plan changed' using errcode='40001'; end if;
        new_version := app_private.write_plan_slot(p_project,actor,cardinality(p_versions)+1,null,p_terms);
        if p_action='propose' then
            perform app_private.send_plan_offer(p_project,new_version,actor);
        end if;
        return new_version;
    end if;
    if cardinality(p_versions) is null or cardinality(p_versions) not between 1 and 100 or
       (select count(distinct id) from unnest(p_versions) id)<>cardinality(p_versions) then
       raise exception 'Select distinct versions' using errcode='22023';
    end if;
    foreach version_id in array p_versions loop
      slot:=array_position(project.plan_versions,version_id);
      if slot is null then raise exception 'Stale proposal' using errcode='40001'; end if;
      select * into strict proposal from public.agreements where (project_id,id)=(p_project,version_id);
      if p_action in ('revise','counter') and cardinality(p_versions)=1 then
        new_version := app_private.write_plan_slot(p_project,actor,slot,version_id,p_terms);
        if p_action='counter' then
            perform app_private.send_plan_offer(p_project,new_version,actor);
        else
            perform app_private.notify_parties(p_project,'revision:'||new_version,'Milestone terms revised',actor);
        end if;
        return new_version;
      elsif p_action='send' and proposal.authored_by=actor then
        perform app_private.send_plan_offer(p_project,version_id,actor);
      elsif p_action='approve' and proposal.authored_by<>actor and
        (case when member_role='client' then proposal.freelancer_consent else proposal.client_consent end) is not null then
        perform app_private.approve_agreement(p_project,version_id,proposal.content_hash,actor);
      else
        raise exception 'Invalid action for this version' using errcode='55000';
      end if;
    end loop;
    return p_project;
end;
$$;
