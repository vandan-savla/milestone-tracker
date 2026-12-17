-- Apply as the database owner in one transaction.
alter table public.projects
    add column if not exists total_amount_minor numeric(30, 0) not null default 0
        check (total_amount_minor >= 0);

\ir workflows/update_project_total.sql

revoke all on function app_private.update_project_total() from public, anon, authenticated, service_role;
create or replace trigger update_project_total
after insert or delete on public.milestones
for each row execute function app_private.update_project_total();

with totals as (
    select project.id, coalesce(sum(milestone.amount_minor), 0) as amount
    from public.projects as project
    left join public.milestones as milestone on milestone.project_id = project.id
    where cardinality(project.plan_versions)=0
    group by project.id
)
update public.projects as project
set total_amount_minor = totals.amount
from totals
where project.id = totals.id and project.total_amount_minor is distinct from totals.amount;

grant select (total_amount_minor) on public.projects to authenticated;
drop view if exists public.project_summaries;
notify pgrst, 'reload schema';
