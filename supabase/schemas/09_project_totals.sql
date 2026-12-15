-- Apply as the database owner in one transaction.
alter table public.projects
    add column if not exists total_amount_minor numeric(30, 0) not null default 0
        check (total_amount_minor >= 0);

create or replace function app_private.update_project_total()
returns trigger language plpgsql set search_path = '' as $$
begin
    if tg_op = 'INSERT' then
        update public.projects set total_amount_minor = total_amount_minor + new.amount_minor
        where id = new.project_id;
    else
        update public.projects set total_amount_minor = total_amount_minor - old.amount_minor
        where id = old.project_id;
    end if;
    return null;
end;
$$;

revoke all on function app_private.update_project_total() from public, anon, authenticated, service_role;
create or replace trigger update_project_total
after insert or delete on public.milestones
for each row execute function app_private.update_project_total();

with totals as (
    select project.id, coalesce(sum(milestone.amount_minor), 0) as amount
    from public.projects as project
    left join public.milestones as milestone on milestone.project_id = project.id
    group by project.id
)
update public.projects as project
set total_amount_minor = totals.amount
from totals
where project.id = totals.id and project.total_amount_minor is distinct from totals.amount;

grant select (total_amount_minor) on public.projects to authenticated;
drop view if exists public.project_summaries;
notify pgrst, 'reload schema';
