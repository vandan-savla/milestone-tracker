-- Projects with an empty array use the original whole-contract workflow.
alter table public.projects add column if not exists plan_versions uuid[] not null default '{}';
alter table public.agreements add column if not exists plan_position integer check (plan_position between 1 and 100);
grant select(plan_versions) on public.projects to authenticated;
grant select(plan_position) on public.agreements to authenticated;
drop index if exists public.agreements_one_published_idx;
drop index if exists public.agreements_one_executed_idx;
create unique index if not exists agreements_published_slot on public.agreements(project_id,coalesce(plan_position,0)) where state='published';
create unique index if not exists agreements_executed_slot on public.agreements(project_id,coalesce(plan_position,0)) where state='executed';
alter policy read_agreements on public.agreements using (
 project_id in (select id from public.projects)
 and (plan_position is not null or state <> 'draft' or authored_by = (select auth.uid()))
);

\ir workflows/save_agreement_draft.sql

\ir workflows/publish_agreement.sql

\ir workflows/approve_agreement.sql

\ir workflows/schedule_followers.sql
\ir workflows/accept_milestone.sql

\ir workflows/process_project_deadlines.sql

\ir workflows/update_project_total.sql

\ir workflows/write_plan_slot.sql

\ir workflows/change_milestone_plan.sql
\ir workflows/create_milestone_project.sql

revoke all on function app_private.write_plan_slot(uuid,uuid,integer,uuid,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.create_milestone_project(jsonb,jsonb),public.change_milestone_plan(uuid,text,uuid[],jsonb) from public,anon;
grant execute on function public.create_milestone_project(jsonb,jsonb),public.change_milestone_plan(uuid,text,uuid[],jsonb) to authenticated;
notify pgrst,'reload schema';
