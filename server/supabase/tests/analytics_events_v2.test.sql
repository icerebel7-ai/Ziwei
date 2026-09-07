begin;

create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'a1200000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'analytics-v2-admin@example.invalid', '', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a1200000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'analytics-v2-user@example.invalid', '', now(), now());

update public.profiles set role = 'admin'
where id = 'a1200000-0000-4000-8000-000000000001';

select ok(has_table_privilege('service_role', 'public.analytics_events', 'SELECT'),
  'service role can read analytics events');
select ok(not has_table_privilege('anon', 'public.analytics_events', 'SELECT'),
  'anonymous clients cannot read analytics events');
select ok(not has_table_privilege('authenticated', 'public.analytics_events', 'INSERT'),
  'authenticated clients cannot insert directly');
select hasnt_column('public', 'analytics_events', 'visitor_id',
  'raw visitor IDs have no storage column');
select ok(has_function_privilege('anon',
  'public.record_analytics_event(uuid,uuid,uuid,text,text)', 'EXECUTE'),
  'anonymous clients can call the constrained recorder');
select ok(has_function_privilege('authenticated',
  'public.record_analytics_event(uuid,uuid,uuid,text,text)', 'EXECUTE'),
  'authenticated clients can call the constrained recorder');

set local role anon;
select is(public.record_analytics_event(
  'a1200010-0000-4000-8000-000000000001',
  'a1200020-0000-4000-8000-000000000001',
  'a1200030-0000-4000-8000-000000000001',
  'page_view', '/'
), true, 'first anonymous page view is accepted');
select is(public.record_analytics_event(
  'a1200010-0000-4000-8000-000000000001',
  'a1200020-0000-4000-8000-000000000001',
  'a1200030-0000-4000-8000-000000000001',
  'page_view', '/'
), false, 'replayed event ID is ignored');
select is(public.record_analytics_event(
  'a1200010-0000-4000-8000-000000000002',
  'a1200020-0000-4000-8000-000000000001',
  'a1200030-0000-4000-8000-000000000001',
  'page_view', '/recharge'
), true, 'repeat visit from one visitor is retained as another page view');
select is(public.record_analytics_event(
  'a1200010-0000-4000-8000-000000000003',
  'a1200020-0000-4000-8000-000000000001',
  'a1200030-0000-4000-8000-000000000001',
  'recharge_view', '/recharge'
), true, 'recharge view is accepted');
select is(public.record_analytics_event(
  'a1200010-0000-4000-8000-000000000006',
  'a1200020-0000-4000-8000-000000000001',
  'a1200030-0000-4000-8000-000000000001',
  'page_view', '/knowledge'
), true, 'normalized knowledge routes are accepted without storing dynamic suffixes');
reset role;

select is((select count(*)::integer from public.analytics_events
  where visitor_hash = pg_catalog.sha256(pg_catalog.convert_to(
    'visitor:v2:a1200020-0000-4000-8000-000000000001', 'UTF8'))),
  4, 'visitor hash supports UV deduplication without retaining the raw ID');
select ok((select bool_and(octet_length(visitor_hash) = 32 and octet_length(session_hash) = 32)
  from public.analytics_events where event_id::text like 'a1200010-%'),
  'visitor and session identifiers are stored as SHA-256 digests');

select throws_ok(
  $$select public.record_analytics_event(
    'a1200010-0000-4000-8000-000000000004', 'a1200020-0000-4000-8000-000000000002',
    'a1200030-0000-4000-8000-000000000002', 'page_view', '/profile/private-value')$$,
  '22023', 'Unsupported analytics path', 'dynamic or sensitive paths are rejected');
select throws_ok(
  $$select public.record_analytics_event(
    'a1200010-0000-4000-8000-000000000004', 'a1200020-0000-4000-8000-000000000002',
    'a1200030-0000-4000-8000-000000000002', 'recharge_view', '/')$$,
  '22023', 'Recharge views must use the recharge path', 'event/path mismatch is rejected');
select throws_ok(
  $$select public.record_analytics_event(
    'a1200010-0000-1000-8000-000000000004', 'a1200020-0000-4000-8000-000000000002',
    'a1200030-0000-4000-8000-000000000002', 'page_view', '/')$$,
  '22023', 'Analytics IDs must be random UUIDv4 values', 'predictable non-v4 IDs are rejected');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1200000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims',
  '{"sub":"a1200000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(public.record_analytics_event(
  'a1200010-0000-4000-8000-000000000005',
  'a1200020-0000-4000-8000-000000000002',
  'a1200030-0000-4000-8000-000000000002',
  'page_view', '/profile'
), true, 'authenticated page view is accepted');
reset role;
select is((select user_id from public.analytics_events
  where event_id = 'a1200010-0000-4000-8000-000000000005'),
  'a1200000-0000-4000-8000-000000000002'::uuid,
  'verified auth context is associated without accepting a user ID parameter');

insert into public.payment_logs (
  user_id, package_id, amount, credits, status, fulfillment_status, environment,
  currency, provider_checkout_session_id, checkout_url, checkout_started_at, credited_at, created_at
) values (
  'a1200000-0000-4000-8000-000000000002', 'analytics-v2-test', 5, 1,
  'completed', 'fulfilled', 'live_mode', 'USD', 'analytics-v2-checkout',
  'https://checkout.example.invalid/v2', now(), now(), now()
);

select is(public.get_admin_analytics(
  'a1200000-0000-4000-8000-000000000001', 7) #>> '{definitionVersion}',
  '2', 'admin analytics uses the V2 contract');
select is(jsonb_array_length(public.get_admin_analytics(
  'a1200000-0000-4000-8000-000000000001', 7) -> 'daily'),
  7, 'V2 response returns a continuous selected range');
select ok((public.get_admin_analytics(
  'a1200000-0000-4000-8000-000000000001', 7) #>> '{summary,pv}')::integer >= 3,
  'summary page views include idempotent first-party events');
select ok((public.get_admin_analytics(
  'a1200000-0000-4000-8000-000000000001', 7) #>> '{funnel,checkoutUsers}')::integer >= 1,
  'checkout stage comes from a completed provider checkout fact');
select ok((public.get_admin_analytics(
  'a1200000-0000-4000-8000-000000000001', 7) #>> '{funnel,payingUsers}')::integer >= 1,
  'paid stage comes from a qualified live fulfilled payment');

select * from finish();
rollback;
