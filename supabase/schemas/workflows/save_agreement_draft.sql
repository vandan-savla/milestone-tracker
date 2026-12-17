create or replace function app_private.save_agreement_draft(
    p_project uuid, p_actor uuid, p_terms jsonb, p_start date, p_expiry timestamptz,
    p_mode text default 'relative', p_review_days integer default 7, p_revision_days integer default 3,
    p_auto_accept boolean default false, p_draft uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
    draft_id uuid;
    parent_id uuid;
begin
    perform 1 from public.projects where id = p_project and state = 'draft' and cardinality(plan_versions)=0 for update;
    if not found then
        raise exception 'Project is unavailable for negotiation' using errcode = '55000';
    end if;
    perform app_private.project_role(p_project, p_actor);
    if p_draft is null then
        select id into parent_id from public.agreements
        where project_id = p_project and state <> 'draft' order by version desc limit 1;
        insert into public.agreements (project_id, version, based_on_id, authored_by, terms,
            earliest_start_date, expires_at, schedule_mode, review_days, revision_days, auto_accept)
        values (p_project, (select coalesce(max(version), 0) + 1 from public.agreements where project_id = p_project),
            parent_id, p_actor, p_terms, p_start, p_expiry, p_mode, p_review_days, p_revision_days, p_auto_accept)
        returning id into draft_id;
    else
        update public.agreements set terms = p_terms, earliest_start_date = p_start, expires_at = p_expiry,
            schedule_mode = p_mode, review_days = p_review_days, revision_days = p_revision_days, auto_accept = p_auto_accept
        where (project_id, id, authored_by, state) = (p_project, p_draft, p_actor, 'draft')
        returning id into draft_id;
        if not found then
            raise exception 'Editable draft not found' using errcode = '42501';
        end if;
    end if;
    return draft_id;
end;
$$;
