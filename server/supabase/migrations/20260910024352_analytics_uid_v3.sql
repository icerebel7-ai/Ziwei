-- V3 keeps V2 available during rollout. Logged-in UV and logged-out browsers
-- are independent populations; do not add them or infer identity across a shared browser.
create or replace function public.get_admin_analytics_v3(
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
    select generate_series(v_start_date, v_end_date, interval '1 day')::date as activity_date
  ),
  event_daily as (
    select
      activity_date,
      count(*) filter (where event_type = 'page_view')::integer as pv,
      count(distinct user_id) filter (where event_type = 'page_view')::integer as uv,
      count(distinct visitor_hash) filter (where event_type = 'page_view' and user_id is null)::integer as anonymous_uv
    from public.analytics_events
    where activity_date >= v_start_date
      and activity_date <= v_end_date
    group by activity_date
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
        else coalesce(e.anonymous_uv, 0)
      end as anonymous_uv,
      case
        when v_tracking_started_date is null or d.activity_date < v_tracking_started_date then null
        else coalesce(e.pv, 0)
      end as pv
    from dates d
    left join event_daily e using (activity_date)
  ),
  daily_json as (
    select jsonb_agg(
      jsonb_build_object(
        'date', activity_date,
        'uv', uv,
      'anonymousUv', anonymous_uv,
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
      'anonymousUv', anonymous_uv,
      'pv', pv
    ) as summary
    from daily_metrics
    where activity_date = v_end_date
  ),
  event_funnel as (
    select
      count(distinct user_id) filter (where event_type = 'page_view')::integer as visitors,
      count(distinct user_id) filter (where event_type = 'recharge_view')::integer as recharge_visitors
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
    'definitionVersion', '3',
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

revoke all on function public.get_admin_analytics_v3(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.get_admin_analytics_v3(uuid, integer)
  to service_role;

