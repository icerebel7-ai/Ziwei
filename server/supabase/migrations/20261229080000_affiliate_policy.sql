BEGIN;
-- Test-mode USD only. Neither a policy nor an approval grants live payout access.
CREATE TABLE private.affiliate_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 partner_id uuid REFERENCES public.affiliate_partners,
 proposer uuid NOT NULL REFERENCES public.profiles,
 proposed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reviewer uuid REFERENCES public.profiles CHECK (reviewer<>proposer),
 reviewed_at timestamptz,
 reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500 AND reason ~ '[^[:space:]]'),
 effective_at timestamptz NOT NULL CHECK (isfinite(effective_at) AND effective_at>proposed_at),
 rate_bps int NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
 window_hours int NOT NULL CHECK (window_hours BETWEEN 1 AND 87600),
 freeze_hours int NOT NULL CHECK (freeze_hours BETWEEN 1 AND 87600),
 cycle_days int NOT NULL CHECK (cycle_days BETWEEN 1 AND 366),
 minimum_minor int NOT NULL CHECK (minimum_minor>=0),
 limit_minor int NOT NULL CHECK (limit_minor>0 AND limit_minor>=minimum_minor),
 payout_enabled boolean NOT NULL,
 CHECK ((reviewer IS NULL)=(reviewed_at IS NULL) AND reviewed_at<effective_at)
);
CREATE UNIQUE INDEX affiliate_policy_schedule ON private.affiliate_policies(partner_id,effective_at)
 NULLS NOT DISTINCT WHERE reviewer IS NOT NULL;
ALTER TABLE private.affiliate_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_policies FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE(reviewer,reviewed_at) ON private.affiliate_policies TO service_role;

CREATE FUNCTION private.change_affiliate_policy(actor uuid, action_name text, payload jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE policy private.affiliate_policies; field text;
BEGIN
 IF action_name='propose_policy' THEN
  IF payload - ARRAY['partner_id','reason','effective_at','rate_bps','window_hours','freeze_hours',
      'cycle_days','minimum_minor','limit_minor','payout_enabled'] <> '{}'
    OR NOT payload ? 'partner_id'
    OR jsonb_typeof(payload->'reason') IS DISTINCT FROM 'string'
    OR jsonb_typeof(payload->'payout_enabled') IS DISTINCT FROM 'boolean'
    OR coalesce(payload->>'effective_at','') !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$'
  THEN RAISE EXCEPTION 'Invalid policy' USING ERRCODE='22023'; END IF;
  FOREACH field IN ARRAY ARRAY['rate_bps','window_hours','freeze_hours','cycle_days','minimum_minor','limit_minor'] LOOP
   IF jsonb_typeof(payload->field) IS DISTINCT FROM 'number' OR payload->>field !~ '^[0-9]{1,10}$'
   THEN RAISE EXCEPTION 'Invalid policy amount' USING ERRCODE='22023'; END IF;
  END LOOP;
  INSERT INTO private.affiliate_policies(partner_id,proposer,reason,effective_at,rate_bps,window_hours,
    freeze_hours,cycle_days,minimum_minor,limit_minor,payout_enabled)
  VALUES ((payload->>'partner_id')::uuid,actor,payload->>'reason',(payload->>'effective_at')::timestamptz,
    (payload->>'rate_bps')::int,(payload->>'window_hours')::int,(payload->>'freeze_hours')::int,
    (payload->>'cycle_days')::int,(payload->>'minimum_minor')::int,(payload->>'limit_minor')::int,
    (payload->>'payout_enabled')::boolean) RETURNING * INTO policy;
 ELSE
  IF payload-'id'<>'{}' THEN RAISE EXCEPTION 'Invalid review'; END IF;
  SELECT * INTO policy FROM private.affiliate_policies WHERE id=(payload->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR policy.reviewer IS NOT NULL OR policy.effective_at<=clock_timestamp()
  THEN RAISE EXCEPTION 'Unavailable version'; END IF;
  IF actor=policy.proposer OR (private.affiliate_pilot_restricted() AND policy.partner_id IS NOT NULL
    AND NOT private.affiliate_pilot_partner(policy.partner_id))
  THEN RAISE EXCEPTION 'Independent review required' USING ERRCODE='42501'; END IF;
  UPDATE private.affiliate_policies SET reviewer=actor,reviewed_at=clock_timestamp()
    WHERE id=policy.id RETURNING * INTO policy;
 END IF;
 INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(actor,action_name,to_jsonb(policy));
END $$;
REVOKE ALL ON FUNCTION private.change_affiliate_policy(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.change_affiliate_policy(uuid,text,jsonb) TO service_role;

DO $migration$
DECLARE def text;
BEGIN
 def:=pg_get_functiondef('public.affiliate_admin_settings_command(uuid,uuid,text,jsonb)'::regprocedure);
 def:=replace(def,'CASE p_action',$patch$CASE p_action
    WHEN 'propose_policy','approve_policy' THEN
      code:='RULE_SAVED'; payload:=p_payload;$patch$);
 def:=replace(def,'IF p_action=''admin_upsert'' THEN',$patch$IF p_action IN ('propose_policy','approve_policy') THEN
    PERFORM private.change_affiliate_policy(p_actor_id,p_action,payload);
  ELSIF p_action='admin_upsert' THEN$patch$);
 IF strpos(def,'change_affiliate_policy')=0 THEN RAISE EXCEPTION 'Missing command anchor'; END IF;
 EXECUTE def;

END $migration$;

CREATE FUNCTION private.current_affiliate_policy(target uuid, at_time timestamptz)
RETURNS private.affiliate_policies LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT v FROM private.affiliate_policies v WHERE v.reviewer IS NOT NULL
 AND (v.partner_id=target OR v.partner_id IS NULL) AND v.effective_at<=at_time
 ORDER BY (v.partner_id IS NOT NULL) DESC,v.effective_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.current_affiliate_policy(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.current_affiliate_policy(uuid,timestamptz) TO service_role;

-- Also replaces the fixed default on databases already carrying #9.
CREATE OR REPLACE FUNCTION private.payment_in_registration_window(customer uuid, paid timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT paid >= u.created_at AND paid < u.created_at + make_interval(hours=>coalesce(v.window_hours,720))
 FROM auth.users u LEFT JOIN public.affiliate_attributions a ON a.user_id=u.id
 LEFT JOIN LATERAL private.current_affiliate_policy(a.partner_id,paid) v ON true
 WHERE u.id=customer
$$;
REVOKE ALL ON FUNCTION private.payment_in_registration_window(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.payment_in_registration_window(uuid,timestamptz) TO service_role;

DO $migration$
DECLARE def text;
BEGIN
 def:=pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure);
 def:=replace(def,'RETURN private.affiliate_finance_before_pilot(p_actor_id,p_action,p_payload);',$patch$
 IF p_action='save_rules' THEN RAISE EXCEPTION 'Policy review required'; END IF;
 RETURN private.affiliate_finance_before_pilot(p_actor_id,p_action,p_payload) ||
  CASE WHEN p_action='admin_overview' THEN jsonb_build_object('policies',coalesce((
    SELECT jsonb_agg(to_jsonb(v) ORDER BY proposed_at DESC) FROM private.affiliate_policies v
    WHERE NOT private.affiliate_pilot_restricted() OR partner_id IS NULL OR private.affiliate_pilot_partner(partner_id)
  ),'[]'))
  WHEN p_action='partner_overview' THEN jsonb_build_object('current_policy',(
   SELECT jsonb_build_object('rate_bps',v.rate_bps,'window_hours',v.window_hours,'freeze_hours',v.freeze_hours)
   FROM public.affiliate_partners ap CROSS JOIN LATERAL private.current_affiliate_policy(ap.id,now()) v
   WHERE ap.user_id=p_actor_id AND v.id IS NOT NULL))
  ELSE '{}'::jsonb END;$patch$);
 IF strpos(def,'Policy review required')=0 THEN RAISE EXCEPTION 'Missing finance anchor'; END IF;
 EXECUTE def;
 -- Preserve the legacy calculation for payments before the first reviewed version.
 def:=pg_get_functiondef('public.capture_affiliate_commission(uuid)'::regprocedure);
 def:=replace(def,'DECLARE p public.payment_logs','DECLARE policy private.affiliate_policies; p public.payment_logs');
 def:=replace(def,'SELECT * INTO r FROM public.affiliate_rules',$patch$
  IF p.environment='test_mode' AND p.provider_paid_at IS NOT NULL THEN
    policy:=private.current_affiliate_policy(a.partner_id,p.provider_paid_at);
  END IF;
  IF policy.id IS NOT NULL THEN
    IF private.payment_in_registration_window(p.user_id,p.provider_paid_at) IS NOT TRUE
    THEN RETURN; END IF;
    r.id:=policy.id; r.first_bps:=policy.rate_bps; r.repeat_bps:=policy.rate_bps; r.mode:='registration';
  ELSE
  SELECT * INTO r FROM public.affiliate_rules$patch$);
 def:=replace(def,'first_paid:=NOT EXISTS','END IF; first_paid:=NOT EXISTS');
 def:=replace(def,'jsonb_build_object(''rule_id'',r.id', $patch$
  CASE WHEN policy.id IS NOT NULL THEN jsonb_build_object(
    'rule_id',policy.id,'mode','registration','first_order',first_paid,'rate_bps',rate,
    'window_hours',policy.window_hours,'freeze_hours',policy.freeze_hours,
    'effective_at',policy.effective_at,'partner_status_at_payment',v_status)
  ELSE jsonb_build_object('rule_id',r.id$patch$);
 def:=replace(def,'''unsupported_currency'' ELSE NULL END),','''unsupported_currency'' ELSE NULL END) END,');
 def:=replace(def,'+interval ''30 days''','+make_interval(hours=>coalesce(policy.freeze_hours,720))');
 IF strpos(def,'policy.freeze_hours,720')=0 OR strpos(def,'END IF; first_paid')=0
 THEN RAISE EXCEPTION 'Missing commission anchor'; END IF;
 EXECUTE def;
END $migration$;

-- Apply the scheduled floor under the existing partner lock, and recheck the
-- current stop switch on submission. Outstanding payments can still be traced.
ALTER TABLE public.affiliate_batches ADD COLUMN policy_id uuid REFERENCES private.affiliate_policies;
DO $migration$
DECLARE def text:=pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
BEGIN
 def:=replace(def,'DECLARE admin boolean','DECLARE policy private.affiliate_policies; admin boolean');
 def:=replace(def,'IF amount<=0 OR amount<coalesce', $patch$
    policy:=private.current_affiliate_policy(v_partner,now());
    IF (p_payload->>'min_amount')::bigint<0 THEN RAISE EXCEPTION 'Invalid threshold'; END IF;
    IF policy.id IS NOT NULL THEN
      IF amount<policy.minimum_minor THEN RAISE EXCEPTION 'No eligible amount or below threshold'; END IF;
      IF amount>policy.limit_minor THEN RAISE EXCEPTION 'Batch limit exceeded'; END IF;
      IF EXISTS(SELECT 1 FROM public.affiliate_batches prev WHERE prev.partner_id=v_partner
        AND prev.currency=v_currency AND prev.status='paid_simulated'
        AND prev.created_at+make_interval(hours=>24*policy.cycle_days)>now())
      THEN RAISE EXCEPTION 'Settlement cycle still open'; END IF;
    END IF;
    IF amount<=0 OR amount<coalesce$patch$);
 def:=replace(def,'amount_minor,created_by) VALUES(v_partner,v_currency,amount,p_actor_id)',
    'amount_minor,created_by,policy_id) VALUES(v_partner,v_currency,amount,p_actor_id,policy.id)');
 def:=replace(def,'next_status:=p_payload->>''status'';', $patch$
    next_status:=p_payload->>'status';
    IF next_status='submitted' THEN
      policy:=private.current_affiliate_policy(b.partner_id,clock_timestamp());
      IF NOT policy.payout_enabled THEN RAISE EXCEPTION 'Simulated submission disabled'; END IF;
      IF b.amount_minor>policy.limit_minor OR b.amount_minor<policy.minimum_minor
        THEN RAISE EXCEPTION 'Batch outside approved bounds'; END IF;
    END IF;$patch$);
 IF strpos(def,'Settlement cycle still open')=0 OR strpos(def,'Simulated submission disabled')=0
    OR strpos(def,'created_by,policy_id')=0 THEN RAISE EXCEPTION 'Missing batch anchor'; END IF;
 EXECUTE def;
END $migration$;
COMMIT;
