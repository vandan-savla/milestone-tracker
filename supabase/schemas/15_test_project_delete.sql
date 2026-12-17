-- Install as the owner in one transaction. Application access is service-role only.
alter table public.agreements drop constraint agreements_project_id_fkey;
alter table public.agreements add constraint agreements_project_id_fkey
    foreign key (project_id) references public.projects(id) on delete cascade;

alter table public.milestones drop constraint milestones_project_id_agreement_id_fkey;
alter table public.milestones add constraint milestones_project_id_agreement_id_fkey
    foreign key (project_id, agreement_id) references public.agreements(project_id, id) on delete cascade;

alter table public.notifications drop constraint notifications_project_id_fkey;
alter table public.notifications add constraint notifications_project_id_fkey
    foreign key (project_id) references public.projects(id) on delete cascade;

\ir workflows/guard_agreement.sql

create or replace function public.delete_test_project(p_project uuid, p_actor uuid, p_updated_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
    project public.projects;
begin
    select * into strict project from public.projects where id = p_project for update;
    if p_actor is distinct from project.created_by or not app_private.has_verified_email(p_actor) then
        raise exception 'Only the project creator can delete a test project' using errcode = '42501';
    end if;
    perform app_private.project_role(p_project, p_actor);
    if project.updated_at is distinct from p_updated_at then
        raise exception 'Reload before deleting this project' using errcode = '40001';
    end if;

    delete from public.projects where id = project.id;
    return project.id;
end;
$$;
revoke all on function public.delete_test_project(uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.delete_test_project(uuid,uuid,timestamptz) to service_role;
notify pgrst, 'reload schema';
