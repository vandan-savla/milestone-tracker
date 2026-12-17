create or replace function public.create_milestone_project(p_project jsonb,p_milestones jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
    actor uuid := auth.uid();
    project uuid;
    item record;
    proposal uuid;
    role text := coalesce(p_project->>'role', 'freelancer');
begin
    if not app_private.has_verified_email(actor) or not exists(select 1 from public.profiles where user_id=actor and deactivated_at is null) then
        raise exception 'Verified profile required' using errcode='42501';
    end if;
    if jsonb_typeof(p_milestones) is distinct from 'array' or jsonb_array_length(p_milestones) not between 1 and 100 then
        raise exception 'Supply 1 to 100 milestones' using errcode='22023';
    end if;
    if role not in ('freelancer', 'client') then
        raise exception 'Invalid project role' using errcode='22023';
    end if;
    insert into public.projects(freelancer_user_id,client_user_id,title,summary,details,currency,timezone)
    values(case when role='freelancer' then actor end, case when role='client' then actor end,p_project->>'title',coalesce(p_project->>'summary',''),coalesce(p_project->'details','{}'),coalesce(p_project->>'currency','INR'),coalesce(p_project->>'timezone','Asia/Kolkata'))
    returning id into project;
    for item in select * from jsonb_array_elements(p_milestones) with ordinality loop
       proposal := app_private.write_plan_slot(project,actor,item.ordinality::integer,null,item.value);
       if coalesce((p_project->>'sendProposal')::boolean,false) then
           perform app_private.send_plan_offer(project,proposal,actor);
       end if;
    end loop;
    return project;
end;
$$;
