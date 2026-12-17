create or replace function app_private.update_project_total()
returns trigger language plpgsql set search_path = '' as $$
begin
    if tg_op = 'INSERT' then
        update public.projects set total_amount_minor = total_amount_minor + new.amount_minor
        where id = new.project_id and cardinality(plan_versions)=0;
    else
        update public.projects set total_amount_minor = total_amount_minor - old.amount_minor
        where id = old.project_id and cardinality(plan_versions)=0;
    end if;
    return null;
end;
$$;
