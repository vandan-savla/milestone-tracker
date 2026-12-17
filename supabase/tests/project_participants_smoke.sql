\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, email_confirmed_at) values
    ('2c0ca56b-28bc-4394-b58a-b94d966c0401', 'names-client@example.invalid', now()),
    ('2c0ca56b-28bc-4394-b58a-b94d966c0402', 'names-freelancer@example.invalid', now()),
    ('2c0ca56b-28bc-4394-b58a-b94d966c0403', 'names-outsider@example.invalid', now());

insert into public.profiles (user_id, display_name) values
    ('2c0ca56b-28bc-4394-b58a-b94d966c0401', 'Client Example'),
    ('2c0ca56b-28bc-4394-b58a-b94d966c0402', 'Freelancer Example'),
    ('2c0ca56b-28bc-4394-b58a-b94d966c0403', 'Outsider Example');

insert into public.projects (id,title,client_user_id,freelancer_user_id) values
    ('2c0ca56b-28bc-4394-b58a-b94d966c0404','Participant test','2c0ca56b-28bc-4394-b58a-b94d966c0401','2c0ca56b-28bc-4394-b58a-b94d966c0402'),
    ('2c0ca56b-28bc-4394-b58a-b94d966c0405','Waiting on invitation',null,'2c0ca56b-28bc-4394-b58a-b94d966c0402');

set local role authenticated;
do $$
declare
    joined uuid := '2c0ca56b-28bc-4394-b58a-b94d966c0404';
    open_seat uuid := '2c0ca56b-28bc-4394-b58a-b94d966c0405';
begin
    perform set_config('request.jwt.claim.sub','2c0ca56b-28bc-4394-b58a-b94d966c0402',true);
    assert (select count(*)=2 from public.project_display_names(array[joined,open_seat]));
    assert (select client_name='Client Example' and freelancer_name='Freelancer Example'
        from public.project_display_names(array[joined]));
    assert (select client_name is null from public.project_display_names(array[open_seat]));
    assert not exists(select 1 from public.profiles where user_id='2c0ca56b-28bc-4394-b58a-b94d966c0401');

    perform set_config('request.jwt.claim.sub','2c0ca56b-28bc-4394-b58a-b94d966c0401',true);
    assert (select freelancer_name='Freelancer Example' from public.project_display_names(array[joined]));
    assert not exists(select 1 from public.project_display_names(array[open_seat]));

    perform set_config('request.jwt.claim.sub','2c0ca56b-28bc-4394-b58a-b94d966c0403',true);
    assert not exists(select 1 from public.project_display_names(array[joined,open_seat]));
end;
$$;

rollback;
