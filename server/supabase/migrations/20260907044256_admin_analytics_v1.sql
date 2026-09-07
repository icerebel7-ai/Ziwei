create table public.daily_user_activity (
  activity_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  primary key (activity_date, user_id)
);

comment on table public.daily_user_activity is
  'One authenticated product activity per user per Asia/Shanghai calendar day.';

alter table public.daily_user_activity enable row level security;
revoke all on table public.daily_user_activity from public, anon, authenticated;
grant select, insert, update, delete on table public.daily_user_activity to service_role;

create index daily_user_activity_user_id_idx
  on public.daily_user_activity (user_id);

create or replace function public.record_daily_activity()
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_activity_date date := (now() at time zone 'Asia/Shanghai')::date;
begin
  if v_user_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise insufficient_privilege using message = 'Anonymous users are not tracked';
  end if;

  if not exists (select 1 from public.profiles where id = v_user_id) then
    raise foreign_key_violation using message = 'Profile not found';
  end if;

  insert into public.daily_user_activity (activity_date, user_id)
  values (v_activity_date, v_user_id)
  on conflict (activity_date, user_id) do nothing;

  return v_activity_date;
end;
$$;

revoke all on function public.record_daily_activity() from public, anon;
grant execute on function public.record_daily_activity() to authenticated;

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
  v_activity_started_date date;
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
  into v_activity_started_date
  from public.daily_user_activity;

  with
  dates as (
    select generate_series(
      v_start_date - 1,
      v_end_date,
      interval '1 day'
    )::date as activity_date
  ),
  product_activity as (
    select activity_date, count(*)::integer as product_dau
    from public.daily_user_activity
    where activity_date >= v_start_date - 1
      and activity_date <= v_end_date
    group by activity_date
  ),
  divination_activity as (
    select
      (created_at at time zone 'Asia/Shanghai')::date as activity_date,
      count(distinct user_id)::integer as core_dau,
      count(*)::integer as divination_count
    from public.divinations
    where created_at >= ((v_start_date - 1)::timestamp at time zone 'Asia/Shanghai')
      and created_at < v_end_exclusive
    group by 1
  ),
  registrations as (
    select
      (created_at at time zone 'Asia/Shanghai')::date as activity_date,
      count(*)::integer as new_users
    from public.profiles
    where created_at >= ((v_start_date - 1)::timestamp at time zone 'Asia/Shanghai')
      and created_at < v_end_exclusive
    group by 1
  ),
  qualifying_payments as (
    select
      (credited_at at time zone 'Asia/Shanghai')::date as activity_date,
      user_id,
      amount::numeric as amount,
      upper(btrim(currency)) as currency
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
  ),
  payment_activity as (
    select
      activity_date,
      count(distinct user_id)::integer as paying_users,
      count(*)::integer as successful_orders
    from qualifying_payments
    group by activity_date
  ),
  revenue_by_currency as (
    select activity_date, currency, sum(amount) as amount
    from qualifying_payments
    where currency ~ '^[A-Z]{3}$'
    group by activity_date, currency
  ),
  revenue_by_date as (
    select activity_date, jsonb_object_agg(currency, amount order by currency) as totals
    from revenue_by_currency
    group by activity_date
  ),
  metric_rows as (
    select
      d.activity_date,
      case
        when v_activity_started_date is null or d.activity_date < v_activity_started_date then null
        else coalesce(pa.product_dau, 0)
      end as product_dau,
      coalesce(da.core_dau, 0) as core_dau,
      coalesce(da.divination_count, 0) as divination_count,
      case
        when coalesce(da.core_dau, 0) = 0 then 0::numeric
        else round(coalesce(da.divination_count, 0)::numeric / da.core_dau, 2)
      end as divinations_per_core_user,
      case
        when v_activity_started_date is null
          or d.activity_date < v_activity_started_date
          or coalesce(pa.product_dau, 0) = 0
          or coalesce(pa.product_dau, 0) < coalesce(da.core_dau, 0)
        then null
        else round(da.core_dau::numeric * 100 / pa.product_dau, 1)
      end as core_conversion_rate,
      coalesce(r.new_users, 0) as new_users,
      coalesce(pay.paying_users, 0) as paying_users,
      coalesce(pay.successful_orders, 0) as successful_orders,
      coalesce(rev.totals, '{}'::jsonb) as base_revenue_by_currency
    from dates d
    left join product_activity pa using (activity_date)
    left join divination_activity da using (activity_date)
    left join registrations r using (activity_date)
    left join payment_activity pay using (activity_date)
    left join revenue_by_date rev using (activity_date)
  ),
  row_json as (
    select
      activity_date,
      jsonb_build_object(
        'productDau', product_dau,
        'coreDau', core_dau,
        'divinationCount', divination_count,
        'divinationsPerCoreUser', divinations_per_core_user,
        'coreConversionRate', core_conversion_rate,
        'newUsers', new_users,
        'payingUsers', paying_users,
        'successfulOrders', successful_orders,
        'baseRevenueByCurrency', base_revenue_by_currency
      ) as metrics
    from metric_rows
  ),
  daily_json as (
    select jsonb_agg(
      metrics || jsonb_build_object(
        'date', activity_date,
        'isPartial', activity_date = v_end_date
      )
      order by activity_date
    ) as rows
    from row_json
    where activity_date >= v_start_date
  ),
  quality as (
    select
      coalesce(jsonb_agg(to_char(activity_date, 'YYYY-MM-DD') order by activity_date)
        filter (where product_dau is not null and product_dau < core_dau), '[]'::jsonb)
        as product_below_core,
      coalesce(jsonb_agg(to_char(activity_date, 'YYYY-MM-DD') order by activity_date)
        filter (where paying_users > successful_orders), '[]'::jsonb)
        as payers_above_orders
    from metric_rows
    where activity_date >= v_start_date
  ),
  payment_quality as (
    select
      count(*) filter (where currency !~ '^[A-Z]{3}$')::integer as malformed_count,
      coalesce(jsonb_agg(distinct currency order by currency)
        filter (where currency ~ '^[A-Z]{3}$'), '[]'::jsonb) as currencies
    from qualifying_payments
    where activity_date >= v_start_date
  )
  select jsonb_build_object(
    'timezone', 'Asia/Shanghai',
    'definitionVersion', '1',
    'generatedAt', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'range', jsonb_build_object(
      'days', p_days,
      'startDate', v_start_date,
      'endDate', v_end_date
    ),
    'activityTrackingAvailable', v_activity_started_date is not null,
    'activityTrackingStartedDate', v_activity_started_date,
    'summary', (select metrics from row_json where activity_date = v_end_date),
    'previousDay', (select metrics from row_json where activity_date = v_end_date - 1),
    'daily', daily_json.rows,
    'dataQuality', jsonb_build_object(
      'productDauBelowCoreDauDates', quality.product_below_core,
      'payingUsersAboveOrdersDates', quality.payers_above_orders,
      'excludedMalformedCurrencyOrders', payment_quality.malformed_count,
      'currencies', payment_quality.currencies
    )
  )
  into v_result
  from daily_json
  cross join quality
  cross join payment_quality;

  return v_result;
end;
$$;

revoke all on function public.get_admin_analytics(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.get_admin_analytics(uuid, integer)
  to service_role;

create index if not exists divinations_created_at_user_id_idx
  on public.divinations (created_at, user_id);

create index if not exists profiles_created_at_idx
  on public.profiles (created_at);

create index if not exists payment_logs_analytics_live_fulfilled_idx
  on public.payment_logs (credited_at, user_id)
  include (amount, currency)
  where status = 'completed'
    and fulfillment_status = 'fulfilled'
    and environment = 'live_mode'
    and credited_at is not null
    and amount > 0;
