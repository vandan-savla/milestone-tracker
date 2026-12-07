insert into storage.buckets (id, name, public) values ('milestone-private', 'milestone-private', false)
on conflict (id) do nothing;

do $$
begin
    if exists (select 1 from storage.buckets where id = 'milestone-private' and public) then
        raise exception 'Existing milestone-private bucket must be private';
    end if;
end;
$$;

-- This app bucket is reached through server-issued URLs, including uploads.
create policy milestone_bucket_backend_only on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'milestone-private')
with check (bucket_id <> 'milestone-private');
