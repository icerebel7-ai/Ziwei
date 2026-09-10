begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, created_at, updated_at)
values
 ('00000000-0000-0000-0000-000000000000', 'a1300000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analytics-v3-admin@example.invalid', '', now(), now()),
 ('00000000-0000-0000-0000-000000000000', 'a1300000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'analytics-v3-a@example.invalid', '', now(), now()),
 ('00000000-0000-0000-0000-000000000000', 'a1300000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'analytics-v3-b@example.invalid', '', now(), now());
update public.profiles set role = 'admin' where id = 'a1300000-0000-4000-8000-000000000001';

create temp table analytics_v3_baseline as
select public.get_admin_analytics_v3('a1300000-0000-4000-8000-000000000001', 7) as payload;

select ok(not has_function_privilege('anon', 'public.get_admin_analytics_v3(uuid,integer)', 'EXECUTE'), 'anonymous cannot aggregate');
select ok(not has_function_privilege('authenticated', 'public.get_admin_analytics_v3(uuid,integer)', 'EXECUTE'), 'normal JWT cannot call privileged aggregator');
select ok(has_function_privilege('service_role', 'public.get_admin_analytics_v3(uuid,integer)', 'EXECUTE'), 'service role can aggregate');
select throws_ok($$select public.get_admin_analytics_v3('a1300000-0000-4000-8000-000000000003',7)$$, '42501', 'Administrator access required', 'aggregator also checks requester is admin');
select throws_ok($$select public.get_admin_analytics_v3('a1300000-0000-4000-8000-000000000001',14)$$, '22023', 'days must be 7, 30, or 90', 'unsupported ranges rejected');

-- First browser visits twice signed out, then signs in as A.
set local role anon;
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000001', 'a1300020-0000-4000-8000-000000000001', 'a1300030-0000-4000-8000-000000000001', 'page_view', '/'), true, 'first signed-out view');
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000001', 'a1300020-0000-4000-8000-000000000001', 'a1300030-0000-4000-8000-000000000001', 'page_view', '/'), false, 'event replay does not inflate PV');
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000002', 'a1300020-0000-4000-8000-000000000001', 'a1300030-0000-4000-8000-000000000001', 'page_view', '/knowledge'), true, 'second page retains same anonymous browser');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1300000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"a1300000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000003', 'a1300020-0000-4000-8000-000000000001', 'a1300030-0000-4000-8000-000000000001', 'page_view', '/profile'), true, 'A signs in on first browser');
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000004', 'a1300020-0000-4000-8000-000000000002', 'a1300030-0000-4000-8000-000000000002', 'page_view', '/recharge'), true, 'A visits on another device');
select public.record_analytics_event('a1300010-0000-4000-8000-000000000007', 'a1300020-0000-4000-8000-000000000001', 'a1300030-0000-4000-8000-000000000001', 'recharge_view', '/recharge');
select public.record_analytics_event('a1300010-0000-4000-8000-000000000008', 'a1300020-0000-4000-8000-000000000002', 'a1300030-0000-4000-8000-000000000002', 'recharge_view', '/recharge');
select set_config('request.jwt.claim.sub', 'a1300000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"a1300000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000005', 'a1300020-0000-4000-8000-000000000002', 'a1300030-0000-4000-8000-000000000002', 'page_view', '/profile'), true, 'B uses the same browser as A');
reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(public.record_analytics_event('a1300010-0000-4000-8000-000000000006', 'a1300020-0000-4000-8000-000000000003', 'a1300030-0000-4000-8000-000000000003', 'page_view', '/'), true, 'another signed-out browser visits');
reset role;

-- A also visited yesterday on both devices. Period UV must not sum daily UV.
insert into public.analytics_events (event_id, activity_date, visitor_hash, session_hash, user_id, event_type, path, occurred_at)
select gen_random_uuid(), (now() at time zone 'Asia/Shanghai')::date - 1, visitor_hash, session_hash, user_id, event_type, path, now() - interval '1 day'
from public.analytics_events where event_id in ('a1300010-0000-4000-8000-000000000003', 'a1300010-0000-4000-8000-000000000004');

create temp table analytics_v3_actual as
select public.get_admin_analytics_v3('a1300000-0000-4000-8000-000000000001', 7) as payload;
select is((select payload->>'definitionVersion' from analytics_v3_actual), '3', 'V3 identity contract');
select is((select (a.payload#>>'{summary,uv}')::int - coalesce((b.payload#>>'{summary,uv}')::int,0) from analytics_v3_actual a cross join analytics_v3_baseline b), 2, 'daily UV uses two UIDs across shared and separate browsers');
select is((select (a.payload#>>'{summary,anonymousUv}')::int - coalesce((b.payload#>>'{summary,anonymousUv}')::int,0) from analytics_v3_actual a cross join analytics_v3_baseline b), 2, 'signed-out browsers deduplicate independently and survive later sign-in');
select is((select (a.payload#>>'{summary,pv}')::int - coalesce((b.payload#>>'{summary,pv}')::int,0) from analytics_v3_actual a cross join analytics_v3_baseline b), 6, 'PV includes both states, excludes replay and recharge events');
select is((select (a.payload#>>'{funnel,visitors}')::int - coalesce((b.payload#>>'{funnel,visitors}')::int,0) from analytics_v3_actual a cross join analytics_v3_baseline b), 2, 'period visitors use distinct UIDs across days');
select is((select (a.payload#>>'{funnel,rechargeVisitors}')::int - coalesce((b.payload#>>'{funnel,rechargeVisitors}')::int,0) from analytics_v3_actual a cross join analytics_v3_baseline b), 1, 'recharge uses UID across devices');
select is((select payload->'summary'->'uv' from analytics_v3_actual), (select payload#>'{daily,6,uv}' from analytics_v3_actual), 'today UV matches last daily row');
select is((select payload->'summary'->'anonymousUv' from analytics_v3_actual), (select payload#>'{daily,6,anonymousUv}' from analytics_v3_actual), 'today anonymous count matches last daily row');
select ok((select bool_and(jsonb_array_length(public.get_admin_analytics_v3('a1300000-0000-4000-8000-000000000001', days)->'daily') = days) from unnest(array[7,30,90]) days), 'all date ranges remain continuous in length');
select is(public.get_admin_analytics('a1300000-0000-4000-8000-000000000001', 7)->>'definitionVersion', '2', 'V2 remains available for staged deployment');
select is((select payload->'funnel'->'payingUsers' from analytics_v3_actual), (select payload->'funnel'->'payingUsers' from analytics_v3_baseline), 'traffic events cannot claim a successful payment');
select * from finish();
rollback;
