-- Display names only, scoped to projects where the caller is an active participant.
-- Keep profile RLS intact so preferences and other profile fields stay private.
create or replace function public.project_display_names(p_project_ids uuid[])
returns table (project_id uuid, client_name text, freelancer_name text)
language sql stable security definer set search_path = '' as $$
    select project.id, client.display_name, freelancer.display_name
    from public.projects as project
    join public.profiles as viewer
        on viewer.user_id = (select auth.uid())
        and viewer.user_id in (project.client_user_id, project.freelancer_user_id)
        and viewer.deactivated_at is null
    left join public.profiles as client on client.user_id = project.client_user_id
    left join public.profiles as freelancer on freelancer.user_id = project.freelancer_user_id
    where cardinality(p_project_ids) between 1 and 100 and project.id = any(p_project_ids);
$$;

revoke all on function public.project_display_names(uuid[]) from public, anon, service_role;
grant execute on function public.project_display_names(uuid[]) to authenticated;
notify pgrst, 'reload schema';
