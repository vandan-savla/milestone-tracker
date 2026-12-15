-- Apply as the database owner in one transaction.
-- PostgREST calls the public invokers using the server-only service role.
-- The Next.js controller supplies actor IDs from verified sessions. Existing
-- private workflow commands keep their own membership and state checks.
-- Only these commands run with their owner's permissions. The service role
-- gets no additional privileges on application tables.
alter function app_private.redeem_project_invite(bytea, uuid) security definer;
alter function app_private.save_agreement_draft(uuid, uuid, jsonb, date, timestamptz, text, integer, integer, boolean, uuid) security definer;
alter function app_private.publish_agreement(uuid, uuid, uuid) security definer;
alter function app_private.approve_agreement(uuid, uuid, bytea, uuid) security definer;
alter function app_private.withdraw_agreement(uuid, uuid, uuid) security definer;
alter function app_private.submit_milestone(uuid, uuid, uuid, text, jsonb) security definer;
alter function app_private.review_submission(uuid, uuid, uuid, uuid, text, jsonb, text, bigint) security definer;
alter function app_private.due_projects(integer) security definer;
alter function app_private.process_project_deadlines(uuid) security definer;
alter function app_private.claim_email_work(integer) security definer;
alter function app_private.finish_email_work(bigint, uuid, text, text) security definer;
alter function app_private.claim_pdf_work(integer) security definer;
alter function app_private.record_signed_pdf(uuid, uuid, uuid, bigint, bytea, text) security definer;
alter function app_private.fail_pdf_work(uuid, uuid, uuid, text, boolean) security definer;
grant usage on schema app_private to service_role;
grant execute on function
    app_private.redeem_project_invite(bytea, uuid),
    app_private.save_agreement_draft(uuid, uuid, jsonb, date, timestamptz, text, integer, integer, boolean, uuid),
    app_private.publish_agreement(uuid, uuid, uuid),
    app_private.approve_agreement(uuid, uuid, bytea, uuid),
    app_private.withdraw_agreement(uuid, uuid, uuid),
    app_private.submit_milestone(uuid, uuid, uuid, text, jsonb),
    app_private.review_submission(uuid, uuid, uuid, uuid, text, jsonb, text, bigint),
    app_private.due_projects(integer),
    app_private.process_project_deadlines(uuid),
    app_private.claim_email_work(integer),
    app_private.finish_email_work(bigint, uuid, text, text),
    app_private.claim_pdf_work(integer),
    app_private.record_signed_pdf(uuid, uuid, uuid, bigint, bytea, text),
    app_private.fail_pdf_work(uuid, uuid, uuid, text, boolean)
to service_role;

create or replace function public.api_redeem_project_invite(p_digest text, p_actor uuid)
returns uuid language sql security invoker set search_path = '' as $$
    select app_private.redeem_project_invite(decode(p_digest, 'hex'), p_actor);
$$;

create or replace function public.api_save_agreement_draft(
    p_project uuid, p_actor uuid, p_terms jsonb, p_start date, p_expiry timestamptz, p_mode text, p_review_days integer, p_revision_days integer, p_auto_accept boolean, p_draft uuid
)
returns uuid language sql security invoker set search_path = '' as $$
    select app_private.save_agreement_draft(p_project, p_actor, p_terms, p_start, p_expiry, p_mode, p_review_days, p_revision_days, p_auto_accept, p_draft);
$$;

create or replace function public.api_publish_agreement(p_project uuid, p_version uuid, p_actor uuid)
returns text language sql security invoker set search_path = '' as $$
    select encode(app_private.publish_agreement(p_project, p_version, p_actor), 'hex');
$$;

create or replace function public.api_approve_agreement(p_project uuid, p_version uuid, p_hash text, p_actor uuid)
returns text language sql security invoker set search_path = '' as $$
    select app_private.approve_agreement(p_project, p_version, decode(p_hash, 'hex'), p_actor);
$$;

create or replace function public.api_withdraw_agreement(p_project uuid, p_version uuid, p_actor uuid)
returns boolean language sql security invoker set search_path = '' as $$
    select app_private.withdraw_agreement(p_project, p_version, p_actor);
$$;

create or replace function public.api_submit_milestone(p_project uuid, p_milestone uuid, p_actor uuid, p_note text, p_files jsonb)
returns uuid language sql security invoker set search_path = '' as $$
    select app_private.submit_milestone(p_project, p_milestone, p_actor, p_note, p_files);
$$;

create or replace function public.api_review_submission(
    p_project uuid, p_milestone uuid, p_submission uuid, p_actor uuid, p_action text, p_decisions jsonb, p_feedback text, p_partial_amount bigint
)
returns text language sql security invoker set search_path = '' as $$
    select app_private.review_submission(p_project, p_milestone, p_submission, p_actor, p_action, p_decisions, p_feedback, p_partial_amount);
$$;

create or replace function public.api_due_projects()
returns table (project_id uuid) language sql stable security invoker set search_path = '' as $$
    select app_private.due_projects(25);
$$;

create or replace function public.api_process_project_deadlines(p_project uuid)
returns boolean language sql security invoker set search_path = '' as $$
    select app_private.process_project_deadlines(p_project);
$$;

create or replace function public.api_claim_email_work()
returns table (id text, project_id uuid, title text, recipient_user_id uuid, delivery_email text,
    encrypted_invite_token text, email_lease_token uuid)
language sql security invoker set search_path = '' as $$
    select notice.id::text, notice.project_id, notice.title, notice.recipient_user_id, notice.delivery_email,
        notice.encrypted_invite_token, notice.email_lease_token
    from app_private.claim_email_work(5) as notice;
$$;

create or replace function public.api_finish_email_work(p_notice text, p_token uuid, p_outcome text, p_error text)
returns boolean language sql security invoker set search_path = '' as $$
    select app_private.finish_email_work(p_notice::bigint, p_token, p_outcome, p_error);
$$;

create or replace function public.api_claim_pdf_work()
returns table (project_id uuid, id uuid, canonical_terms text, content_hash text,
    freelancer_consent jsonb, client_consent jsonb, executed_at timestamptz, pdf_lease_token uuid)
language sql security invoker set search_path = '' as $$
    select agreement.project_id, agreement.id, agreement.canonical_terms, encode(agreement.content_hash, 'hex'),
        agreement.freelancer_consent, agreement.client_consent, agreement.executed_at, agreement.pdf_lease_token
    from app_private.claim_pdf_work(3) as agreement;
$$;

create or replace function public.api_record_signed_pdf(
    p_project uuid, p_version uuid, p_token uuid, p_byte_count bigint, p_hash text, p_certificate text
)
returns boolean language sql security invoker set search_path = '' as $$
    select app_private.record_signed_pdf(p_project, p_version, p_token, p_byte_count, decode(p_hash, 'hex'), p_certificate);
$$;

create or replace function public.api_fail_pdf_work(p_project uuid, p_version uuid, p_token uuid, p_error text)
returns boolean language sql security invoker set search_path = '' as $$
    select app_private.fail_pdf_work(p_project, p_version, p_token, p_error, true);
$$;

revoke all on function
    public.api_redeem_project_invite(text, uuid),
    public.api_save_agreement_draft(uuid, uuid, jsonb, date, timestamptz, text, integer, integer, boolean, uuid),
    public.api_publish_agreement(uuid, uuid, uuid),
    public.api_approve_agreement(uuid, uuid, text, uuid),
    public.api_withdraw_agreement(uuid, uuid, uuid),
    public.api_submit_milestone(uuid, uuid, uuid, text, jsonb),
    public.api_review_submission(uuid, uuid, uuid, uuid, text, jsonb, text, bigint),
    public.api_due_projects(),
    public.api_process_project_deadlines(uuid),
    public.api_claim_email_work(),
    public.api_finish_email_work(text, uuid, text, text),
    public.api_claim_pdf_work(),
    public.api_record_signed_pdf(uuid, uuid, uuid, bigint, text, text),
    public.api_fail_pdf_work(uuid, uuid, uuid, text)
from public, anon, authenticated;
grant execute on function
    public.api_redeem_project_invite(text, uuid),
    public.api_save_agreement_draft(uuid, uuid, jsonb, date, timestamptz, text, integer, integer, boolean, uuid),
    public.api_publish_agreement(uuid, uuid, uuid),
    public.api_approve_agreement(uuid, uuid, text, uuid),
    public.api_withdraw_agreement(uuid, uuid, uuid),
    public.api_submit_milestone(uuid, uuid, uuid, text, jsonb),
    public.api_review_submission(uuid, uuid, uuid, uuid, text, jsonb, text, bigint),
    public.api_due_projects(),
    public.api_process_project_deadlines(uuid),
    public.api_claim_email_work(),
    public.api_finish_email_work(text, uuid, text, text),
    public.api_claim_pdf_work(),
    public.api_record_signed_pdf(uuid, uuid, uuid, bigint, text, text),
    public.api_fail_pdf_work(uuid, uuid, uuid, text)
to service_role;

notify pgrst, 'reload schema';
