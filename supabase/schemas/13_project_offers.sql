-- Apply after 12_project_lifecycle.sql as the database owner in one transaction.
alter table public.projects alter column freelancer_user_id drop not null;
alter table public.projects add column created_by uuid references public.profiles(user_id);
update public.projects set created_by = freelancer_user_id;
alter table public.projects alter column created_by set not null;
alter table public.projects add constraint projects_creator_is_participant
    check (created_by is not distinct from freelancer_user_id or created_by is not distinct from client_user_id);
alter table public.projects drop constraint projects_check2;
alter table public.projects add constraint projects_redeemed_invite
    check (invite_redeemed_at is null or
        (client_user_id is not null and freelancer_user_id is not null and invite_redeemed_at < invite_expires_at));

create function app_private.set_project_creator() returns trigger
language plpgsql set search_path = '' as $$
begin
    new.created_by := coalesce(new.created_by, new.freelancer_user_id, new.client_user_id);
    return new;
end;
$$;
revoke all on function app_private.set_project_creator() from public, anon, authenticated, service_role;
create trigger set_project_creator before insert on public.projects
    for each row execute function app_private.set_project_creator();

grant select (created_by), insert (client_user_id) on public.projects to authenticated;
alter policy insert_own_project on public.projects with check (
    num_nonnulls(freelancer_user_id, client_user_id) = 1
    and created_by in (select user_id from public.profiles)
);
alter policy update_own_project on public.projects
    using (created_by in (select user_id from public.profiles))
    with check (created_by in (select user_id from public.profiles));

\ir workflows/project_invitations.sql
\ir workflows/write_plan_slot.sql
\ir workflows/change_milestone_plan.sql
\ir workflows/create_milestone_project.sql
notify pgrst, 'reload schema';
