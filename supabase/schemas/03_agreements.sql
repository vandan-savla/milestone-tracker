-- A published row is an immutable snapshot. Only its lifecycle and empty consent slots can change.
\ir workflows/guard_agreement.sql

create trigger guard_agreement before insert or update or delete on public.agreements
    for each row execute function app_private.guard_agreement();

\ir workflows/save_agreement_draft.sql

-- Draft terms contain scope, exclusions, and an ordered milestones array. Criterion keys are stable per milestone.
create function app_private.validate_terms(p_terms jsonb) returns void
language plpgsql set search_path = '' as $$
declare
    milestone jsonb;
    criterion jsonb;
begin
    if nullif(btrim(p_terms ->> 'scope'), '') is null
       or jsonb_typeof(p_terms -> 'milestones') is distinct from 'array'
       or jsonb_typeof(coalesce(p_terms -> 'exclusions', '[]')) <> 'array' then
        raise exception 'Contract scope and a milestone list are required' using errcode = '23514';
    end if;
    if jsonb_array_length(p_terms -> 'milestones') = 0 then
        raise exception 'At least one milestone is required' using errcode = '23514';
    end if;
    for milestone in select value from jsonb_array_elements(p_terms -> 'milestones') loop
        if nullif(btrim(milestone ->> 'title'), '') is null or nullif(btrim(milestone ->> 'deliverables'), '') is null
           or coalesce((milestone ->> 'amount_minor')::bigint, -1) < 0 or coalesce((milestone ->> 'duration_days')::integer, 0) < 1
           or coalesce((milestone ->> 'revision_allowance')::integer, 0) < 0
           or jsonb_typeof(coalesce(milestone -> 'details', '{}')) <> 'object'
           or jsonb_typeof(milestone -> 'criteria') is distinct from 'array'
           or jsonb_typeof(coalesce(milestone -> 'required_artifacts', '[]')) <> 'array' then
            raise exception 'Invalid milestone terms' using errcode = '23514';
        end if;
        for criterion in select value from jsonb_array_elements(milestone -> 'criteria') loop
            if coalesce(criterion ->> 'key', '') !~ '^[A-Za-z0-9_-]{1,64}$'
               or nullif(btrim(criterion ->> 'description'), '') is null
               or jsonb_typeof(coalesce(criterion -> 'mandatory', 'true')) <> 'boolean' then
                raise exception 'Invalid acceptance criterion' using errcode = '23514';
            end if;
        end loop;
        if exists (select 1 from jsonb_array_elements(milestone -> 'criteria')
            group by value ->> 'key' having count(*) > 1) then
            raise exception 'Duplicate criterion key' using errcode = '23514';
        end if;
        if exists (select 1 from jsonb_array_elements_text(coalesce(milestone -> 'required_artifacts', '[]'))
            where value is null or btrim(value) = '') then
            raise exception 'Required artifacts must have nonempty names' using errcode = '23514';
        end if;
    end loop;
end;
$$;

\ir workflows/publish_agreement.sql

create function app_private.withdraw_agreement(p_project uuid, p_version uuid, p_actor uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
    perform 1 from public.projects where id = p_project for update;
    perform app_private.project_role(p_project, p_actor);
    update public.agreements set state = 'withdrawn', state_changed_at = clock_timestamp(), proposal_reminder_at = null
    where (project_id, id) = (p_project, p_version) and state = 'published' and expires_at > clock_timestamp();
    if not found then
        return false;
    end if;
    perform app_private.notify_parties(p_project, 'withdrawn:' || p_version, 'Proposal withdrawn', p_actor);
    return true;
end;
$$;

\ir workflows/approve_agreement.sql
