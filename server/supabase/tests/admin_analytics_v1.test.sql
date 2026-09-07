begin;

create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'a1100000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'analytics-admin@example.invalid', '', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a1100000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'analytics-user@example.invalid', '', now(), now());

update public.profiles
set role = 'admin', created_at = now()
where id = 'a1100000-0000-4000-8000-000000000001';

update public.profiles
set role = 'user', created_at = now()
where id = 'a1100000-0000-4000-8000-000000000002';

select ok(
  has_table_privilege('service_role', 'public.daily_user_activity', 'SELECT'),
  'service_role can read daily activity'
);
select ok(
  not has_table_privilege('authenticated', 'public.daily_user_activity', 'SELECT'),
  'authenticated cannot read raw daily activity'
);
select ok(
  not has_table_privilege('authenticated', 'public.daily_user_activity', 'INSERT'),
  'authenticated cannot directly insert raw daily activity'
);
select ok(
  has_function_privilege('authenticated', 'public.record_daily_activity()', 'EXECUTE'),
  'authenticated can execute activity recorder'
);
select ok(
  not has_function_privilege('anon', 'public.record_daily_activity()', 'EXECUTE'),
  'anon cannot execute activity recorder'
);
select ok(
  has_function_privilege('service_role', 'public.get_admin_analytics(uuid,integer)', 'EXECUTE'),
  'service_role can execute analytics aggregation'
);
select ok(
  not has_function_privilege('authenticated', 'public.get_admin_analytics(uuid,integer)', 'EXECUTE'),
  'authenticated cannot execute analytics aggregation'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1100000-0000-4000-8000-000000000002', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"a1100000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false}',
  true
);
select lives_ok('select public.record_daily_activity()', 'first activity write succeeds');
select lives_ok('select public.record_daily_activity()', 'duplicate activity write is idempotent');
reset role;

select is(
  (select count(*)::integer from public.daily_user_activity
   where user_id = 'a1100000-0000-4000-8000-000000000002'),
  1,
  'duplicate activity writes produce one daily row'
);

insert into public.divinations (user_id, question, cards, interpretation, created_at)
values (
  'a1100000-0000-4000-8000-000000000002',
  'analytics test', array['one', 'two', 'three'], 'analytics test', now()
);

insert into public.payment_logs (
  user_id, package_id, amount, credits, status, fulfillment_status,
  environment, currency, credited_at, created_at
) values (
  'a1100000-0000-4000-8000-000000000002', 'analytics-test', 12.34, 1,
  'completed', 'fulfilled', 'live_mode', 'zzz', now(), now()
);

select throws_ok(
  $$select public.get_admin_analytics('a1100000-0000-4000-8000-000000000002', 7)$$,
  '42501',
  'Administrator access required',
  'aggregation rejects a non-admin requester'
);
select throws_ok(
  $$select public.get_admin_analytics('a1100000-0000-4000-8000-000000000001', 14)$$,
  '22023',
  'days must be 7, 30, or 90',
  'aggregation rejects unsupported ranges'
);
select is(
  jsonb_array_length(public.get_admin_analytics(
    'a1100000-0000-4000-8000-000000000001', 7
  ) -> 'daily'),
  7,
  'aggregation returns every day in the selected range'
);
select is(
  public.get_admin_analytics('a1100000-0000-4000-8000-000000000001', 7)
    #>> '{timezone}',
  'Asia/Shanghai',
  'aggregation declares the business timezone'
);

select * from finish();
rollback;
