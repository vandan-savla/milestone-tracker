create or replace function app_private.guard_agreement() returns trigger
language plpgsql set search_path = '' as $$
begin
    if tg_op = 'INSERT' then
        if new.state <> 'draft' then
            raise exception 'New agreements must be drafts' using errcode = '23514';
        end if;
        return new;
    end if;
    if tg_op = 'DELETE' then
        -- The project cascade is allowed only after its parent row is gone.
        if old.state <> 'draft' and (
            pg_trigger_depth() = 1 or exists (select 1 from public.projects where id = old.project_id)
        ) then
            raise exception 'Published agreement cannot be deleted' using errcode = '23514';
        end if;
        return old;
    end if;
    if (new.project_id, new.id, new.version, new.based_on_id, new.authored_by, new.created_at)
       is distinct from (old.project_id, old.id, old.version, old.based_on_id, old.authored_by, old.created_at) then
        raise exception 'Agreement version identity is immutable' using errcode = '23514';
    end if;
    if (old.state = 'draft' and new.state not in ('draft', 'published'))
       or (old.state = 'published' and new.state = 'draft')
       or (old.state not in ('draft', 'published') and
            (to_jsonb(new) - array['pdf_state', 'pdf_metadata', 'pdf_retry_at', 'pdf_attempts', 'pdf_lease_token', 'pdf_lease_until', 'pdf_error_code'])
            is distinct from
            (to_jsonb(old) - array['pdf_state', 'pdf_metadata', 'pdf_retry_at', 'pdf_attempts', 'pdf_lease_token', 'pdf_lease_until', 'pdf_error_code']))
       or (old.pdf_state = 'ready' and new is distinct from old)
       or (old.state = 'published' and (new.terms, new.earliest_start_date, new.schedule_mode, new.review_days,
            new.revision_days, new.auto_accept, new.expires_at, new.canonical_terms, new.content_hash, new.published_at)
          is distinct from (old.terms, old.earliest_start_date, old.schedule_mode, old.review_days,
            old.revision_days, old.auto_accept, old.expires_at, old.canonical_terms, old.content_hash, old.published_at))
       or (old.freelancer_consent is not null and new.freelancer_consent is distinct from old.freelancer_consent)
       or (old.client_consent is not null and new.client_consent is distinct from old.client_consent) then
        raise exception 'Published terms and recorded consents are immutable' using errcode = '23514';
    end if;
    return new;
end;
$$;
