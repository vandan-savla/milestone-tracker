-- Caller holds the project lock. Each edit gets a new identity, including draft edits.
create or replace function app_private.write_plan_slot(p_project uuid,p_actor uuid,p_slot integer,p_previous uuid,p_terms jsonb)
returns uuid language plpgsql set search_path='' as $$
declare
    project public.projects;
    previous public.agreements;
    new_id uuid;
    delivery_position integer;
    price bigint := (p_terms->>'amount_minor')::bigint;
    duration integer := (p_terms->>'duration_days')::integer;
    start_day date := (p_terms->>'start_date')::date;
    snapshot_terms jsonb;
    review_window integer := coalesce((p_terms->>'review_days')::integer, 7);
    revisions integer := coalesce((p_terms->>'revision_allowance')::integer, 0);
    acceptance jsonb;
begin
    select * into strict project from public.projects where id=p_project for update;
    if project.state='closed' or p_slot not between 1 and least(100, cardinality(project.plan_versions)+1)
       or project.plan_versions[p_slot] is distinct from p_previous then
        raise exception 'Milestone changed' using errcode='40001';
    end if;
    if p_previous is not null then
        select * into strict previous from public.agreements where (project_id,id)=(p_project,p_previous);
        if previous.state='executed' then raise exception 'Approved terms are locked' using errcode='55000'; end if;
        update public.agreements set state='superseded',state_changed_at=clock_timestamp(),proposal_reminder_at=null
          where (project_id,id)=(p_project,p_previous) and state='published';
        delivery_position := previous.plan_position;
    else
        -- Preserve positions from a previously signed whole-project agreement.
        delivery_position := greatest(
            (select max(position) from public.milestones where project_id=p_project),
            (select max(plan_position) from public.agreements where project_id=p_project),
            0
        ) + 1;
    end if;
    if price is null or price<0 or price>9007199254740991 or duration is null or duration not between 1 and 3660
       or review_window not between 1 and 30 or revisions not between 0 and 20
       or length(coalesce(p_terms->>'proposal_note',''))>3000
       or start_day is null or coalesce(length(btrim(p_terms->>'title')),0) not between 1 and 200
       or coalesce(length(btrim(p_terms->>'deliverables')),0) not between 1 and 10000 then
        raise exception 'Invalid milestone terms' using errcode='22023';
    end if;
    if p_terms ? 'acceptance_criteria' then
        if jsonb_typeof(p_terms->'acceptance_criteria') <> 'array'
           or jsonb_array_length(p_terms->'acceptance_criteria') not between 1 and 20 then
            raise exception 'Supply 1 to 20 acceptance criteria' using errcode='22023';
        end if;
        select jsonb_agg(jsonb_build_object('key','criterion_'||ordinality,
            'description',value,'mandatory',true) order by ordinality)
        into acceptance from jsonb_array_elements_text(p_terms->'acceptance_criteria') with ordinality;
    else
        acceptance := jsonb_build_array(jsonb_build_object('key','delivery',
            'description',p_terms->>'deliverables','mandatory',true));
    end if;
    snapshot_terms:=jsonb_build_object('scope',p_terms->>'deliverables',
      'proposal_note',coalesce(p_terms->>'proposal_note',''),
      'exclusions',coalesce(p_terms->'exclusions','[]'::jsonb),
      'milestones',jsonb_build_array(jsonb_build_object('title',p_terms->>'title','deliverables',p_terms->>'deliverables',
        'amount_minor',price,'duration_days',duration,'criteria',acceptance,
        'revision_allowance',revisions,'required_artifacts','[]'::jsonb,'details','{}'::jsonb)));
    if p_terms ? 'acceptance_criteria' then
        perform app_private.validate_terms(snapshot_terms);
    end if;
    insert into public.agreements(project_id,plan_position,version,based_on_id,authored_by,terms,earliest_start_date,expires_at,review_days)
    select p_project,delivery_position,coalesce(max(version),0)+1,p_previous,p_actor,snapshot_terms,start_day,
      clock_timestamp()+interval '7 days',review_window
      from public.agreements where project_id=p_project returning id into new_id;
    update public.projects set plan_versions[p_slot]=new_id,updated_at=clock_timestamp(),
      state=case when state='completed' then 'active' else state end,
      total_amount_minor=total_amount_minor+price-coalesce((previous.terms#>>'{milestones,0,amount_minor}')::bigint,0)
      where id=p_project;
    return new_id;
end;
$$;
