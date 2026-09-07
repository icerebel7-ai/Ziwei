create table public.analytics_events (
  event_id uuid primary key,
  activity_date date not null,
  visitor_hash bytea not null check (octet_length(visitor_hash) = 32),
  session_hash bytea not null check (octet_length(session_hash) = 32),
  user_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('page_view', 'recharge_view')),
  path text not null check (char_length(path) between 1 and 32),
  occurred_at timestamptz not null default now()
);

comment on table public.analytics_events is
  'Privacy-minimized first-party analytics. Browser visitor/session UUIDs are stored only as domain-separated SHA-256 digests.';
comment on column public.analytics_events.path is
  'Canonical route only; never contains query strings, fragments, referrers, or user content.';

alter table public.analytics_events enable row level security;
revoke all on table public.analytics_events from public, anon, authenticated;
grant select, insert, update, delete on table public.analytics_events to service_role;

create index analytics_events_activity_type_visitor_idx
  on public.analytics_events (activity_date, event_type, visitor_hash);
create index analytics_events_user_id_idx
  on public.analytics_events (user_id)
  where user_id is not null;

alter table public.payment_logs
  add column if not exists checkout_started_at timestamptz;

update public.payment_logs
set checkout_started_at = created_at
where checkout_started_at is null
  and provider_checkout_session_id is not null
  and btrim(provider_checkout_session_id) <> ''
  and checkout_url is not null
  and btrim(checkout_url) <> '';

comment on column public.payment_logs.checkout_started_at is
  'First successful provider checkout creation time; immutable after it is set.';

create or replace function public.record_analytics_event(
  p_event_id uuid,
  p_visitor_id uuid,
  p_session_id uuid,
  p_event_type text,
  p_path text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_activity_date date := (now() at time zone 'Asia/Shanghai')::date;
  v_user_id uuid := (select auth.uid());
  v_inserted boolean;
begin
  if p_event_id is null or p_visitor_id is null or p_session_id is null then
    raise invalid_parameter_value using message = 'Event, visitor, and session IDs are required';
  end if;

  if substring(p_event_id::text from 15 for 1) <> '4'
    or substring(p_visitor_id::text from 15 for 1) <> '4'
    or substring(p_session_id::text from 15 for 1) <> '4'
  then
    raise invalid_parameter_value using message = 'Analytics IDs must be random UUIDv4 values';
  end if;

  if p_event_type not in ('page_view', 'recharge_view') then
    raise invalid_parameter_value using message = 'Unsupported analytics event';
  end if;

  if p_path not in (
    '/', '/auth', '/daily-fortune', '/divination', '/history', '/knowledge',
    '/privacy', '/profile', '/recharge', '/refund', '/terms'
  ) then
    raise invalid_parameter_value using message = 'Unsupported analytics path';
  end if;

  if p_event_type = 'recharge_view' and p_path <> '/recharge' then
    raise invalid_parameter_value using message = 'Recharge views must use the recharge path';
  end if;

  if v_user_id is not null and not exists (
    select 1 from public.profiles where id = v_user_id
  ) then
    v_user_id := null;
  end if;

  insert into public.analytics_events (
    event_id,
    activity_date,
    visitor_hash,
    session_hash,
    user_id,
    event_type,
    path
  ) values (
    p_event_id,
    v_activity_date,
    pg_catalog.sha256(pg_catalog.convert_to('visitor:v2:' || p_visitor_id::text, 'UTF8')),
    pg_catalog.sha256(pg_catalog.convert_to('session:v2:' || p_session_id::text, 'UTF8')),
    v_user_id,
    p_event_type,
    p_path
  )
  on conflict (event_id) do nothing
  returning true into v_inserted;

  return coalesce(v_inserted, false);
end;
$$;

revoke all on function public.record_analytics_event(uuid, uuid, uuid, text, text)
  from public;
grant execute on function public.record_analytics_event(uuid, uuid, uuid, text, text)
  to anon, authenticated;

create or replace function public.get_admin_analytics(
  p_requester_id uuid,
  p_days integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_end_date date;
  v_start_date date;
  v_end_exclusive timestamptz;
  v_tracking_started_date date;
  v_result jsonb;
begin
  if p_days is null or p_days not in (7, 30, 90) then
    raise invalid_parameter_value using message = 'days must be 7, 30, or 90';
  end if;

  if p_requester_id is null or not exists (
    select 1
    from public.profiles
    where id = p_requester_id and role = 'admin'
  ) then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;

  v_end_date := (now() at time zone 'Asia/Shanghai')::date;
  v_start_date := v_end_date - (p_days - 1);
  v_end_exclusive := ((v_end_date + 1)::timestamp at time zone 'Asia/Shanghai');

  select min(activity_date)
  into v_tracking_started_date
  from public.analytics_events;

  with
  dates as (
    select generate_series(v_start_date - 1, v_end_date, interval '1 day')::date as activity_date
  ),
  event_daily as (
    select
      activity_date,
      count(*) filter (where event_type = 'page_view')::integer as pv,
      count(distinct visitor_hash) filter (where event_type = 'page_view')::integer as uv
    from public.analytics_events
    where activity_date >= v_start_date - 1
      and activity_date <= v_end_date
    group by activity_date
  ),
  payment_daily as (
    select
      (credited_at at time zone 'Asia/Shanghai')::date as activity_date,
      count(distinct user_id)::integer as paying_users
    from public.payment_logs
    where credited_at >= ((v_start_date - 1)::timestamp at time zone 'Asia/Shanghai')
      and credited_at < v_end_exclusive
      and status = 'completed'
      and fulfillment_status = 'fulfilled'
      and environment = 'live_mode'
      and credited_at is not null
      and amount > 0
      and currency is not null
      and btrim(currency) <> ''
    group by 1
  ),
  daily_metrics as (
    select
      d.activity_date,
      case
        when v_tracking_started_date is null or d.activity_date < v_tracking_started_date then null
        else coalesce(e.uv, 0)
      end as uv,
      case
        when v_tracking_started_date is null or d.activity_date < v_tracking_started_date then null
        else coalesce(e.pv, 0)
      end as pv,
      coalesce(p.paying_users, 0) as paying_users
    from dates d
    left join event_daily e using (activity_date)
    left join payment_daily p using (activity_date)
  ),
  daily_json as (
    select jsonb_agg(
      jsonb_build_object(
        'date', activity_date,
        'uv', uv,
        'pv', pv,
        'isPartial', activity_date = v_end_date
      ) order by activity_date
    ) as rows
    from daily_metrics
    where activity_date >= v_start_date
  ),
  summary_metrics as (
    select jsonb_build_object(
      'uv', uv,
      'pv', pv
    ) as summary
    from daily_metrics
    where activity_date = v_end_date
  ),
  event_funnel as (
    select
      count(distinct visitor_hash) filter (where event_type = 'page_view')::integer as visitors,
      count(distinct visitor_hash) filter (where event_type = 'recharge_view')::integer as recharge_visitors
    from public.analytics_events
    where activity_date >= v_start_date
      and activity_date <= v_end_date
  ),
  checkout_funnel as (
    select count(distinct user_id)::integer as checkout_users
    from public.payment_logs
    where checkout_started_at >= (v_start_date::timestamp at time zone 'Asia/Shanghai')
      and checkout_started_at < v_end_exclusive
      and environment = 'live_mode'
      and provider_checkout_session_id is not null
      and btrim(provider_checkout_session_id) <> ''
      and checkout_url is not null
      and btrim(checkout_url) <> ''
  ),
  payment_funnel as (
    select count(distinct user_id)::integer as paying_users
    from public.payment_logs
    where credited_at >= (v_start_date::timestamp at time zone 'Asia/Shanghai')
      and credited_at < v_end_exclusive
      and status = 'completed'
      and fulfillment_status = 'fulfilled'
      and environment = 'live_mode'
      and credited_at is not null
      and amount > 0
      and currency is not null
      and btrim(currency) <> ''
  ),
  funnel_metrics as (
    select
      case when v_tracking_started_date is null then null else e.visitors end as visitors,
      case when v_tracking_started_date is null then null else e.recharge_visitors end as recharge_visitors,
      c.checkout_users,
      p.paying_users
    from event_funnel e
    cross join checkout_funnel c
    cross join payment_funnel p
  )
  select jsonb_build_object(
    'timezone', 'Asia/Shanghai',
    'definitionVersion', '2',
    'generatedAt', to_char(statement_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'range', jsonb_build_object('days', p_days, 'startDate', v_start_date, 'endDate', v_end_date),
    'trackingStartedDate', v_tracking_started_date,
    'summary', summary_metrics.summary || jsonb_build_object(
      'overallConversionRate', case
        when funnel_metrics.visitors is null or funnel_metrics.visitors = 0
          or funnel_metrics.paying_users > funnel_metrics.visitors then null
        else round(funnel_metrics.paying_users::numeric * 100 / funnel_metrics.visitors, 1)
      end
    ),
    'daily', daily_json.rows,
    'funnel', jsonb_build_object(
      'visitors', funnel_metrics.visitors,
      'rechargeVisitors', funnel_metrics.recharge_visitors,
      'checkoutUsers', funnel_metrics.checkout_users,
      'payingUsers', funnel_metrics.paying_users,
      'visitToRechargeRate', case
        when funnel_metrics.visitors is null or funnel_metrics.visitors = 0
          or funnel_metrics.recharge_visitors > funnel_metrics.visitors then null
        else round(funnel_metrics.recharge_visitors::numeric * 100 / funnel_metrics.visitors, 1)
      end,
      'rechargeToCheckoutRate', case
        when funnel_metrics.recharge_visitors is null or funnel_metrics.recharge_visitors = 0
          or funnel_metrics.checkout_users > funnel_metrics.recharge_visitors then null
        else round(funnel_metrics.checkout_users::numeric * 100 / funnel_metrics.recharge_visitors, 1)
      end,
      'checkoutToPaidRate', case
        when funnel_metrics.checkout_users = 0 or funnel_metrics.paying_users > funnel_metrics.checkout_users then null
        else round(funnel_metrics.paying_users::numeric * 100 / funnel_metrics.checkout_users, 1)
      end,
      'overallConversionRate', case
        when funnel_metrics.visitors is null or funnel_metrics.visitors = 0
          or funnel_metrics.paying_users > funnel_metrics.visitors then null
        else round(funnel_metrics.paying_users::numeric * 100 / funnel_metrics.visitors, 1)
      end
    )
  )
  into v_result
  from daily_json
  cross join summary_metrics
  cross join funnel_metrics;

  return v_result;
end;
$$;

revoke all on function public.get_admin_analytics(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.get_admin_analytics(uuid, integer)
  to service_role;

create index if not exists payment_logs_analytics_checkout_idx
  on public.payment_logs (checkout_started_at, user_id)
  where environment = 'live_mode'
    and provider_checkout_session_id is not null
    and checkout_url is not null;
