-- Simulation delivery evidence is isolated from the credit fulfillment engine.
CREATE TABLE private.affiliate_pilot_simulation_deliveries (
 webhook_id text PRIMARY KEY CHECK(length(webhook_id) BETWEEN 1 AND 200),
 body_sha256 text NOT NULL CHECK(body_sha256 ~ '^[0-9a-f]{64}$'),
 payment_id uuid NOT NULL REFERENCES public.payment_logs(id) ON DELETE RESTRICT,
 event_type text NOT NULL, resource_id text NOT NULL CHECK(left(resource_id,10)='pilot_sim_'),
 normalized jsonb NOT NULL,result jsonb NOT NULL,
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_pilot_simulation_resource ON private.affiliate_pilot_simulation_deliveries(resource_id,event_type);
ALTER TABLE private.affiliate_pilot_simulation_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_pilot_simulation_deliveries FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON private.affiliate_pilot_simulation_deliveries TO service_role;
CREATE FUNCTION public.affiliate_pilot_simulate(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE p public.payment_logs%ROWTYPE; partner uuid; webhook text; fingerprint text; kind text; resource text;
 amount bigint; v_currency text; occurred timestamptz; v_normalized jsonb; previous private.affiliate_pilot_simulation_deliveries%ROWTYPE; response jsonb;
BEGIN
 IF NOT private.affiliate_pilot_restricted() OR NOT EXISTS(SELECT 1 FROM private.affiliate_pilot_members m JOIN public.profiles pr ON pr.id=m.user_id WHERE m.user_id=p_actor_id AND m.enabled AND pr.role='admin') THEN RAISE EXCEPTION 'Pilot administrator required' USING ERRCODE='42501'; END IF;
 IF p_action NOT IN ('succeeded','refund','dispute') OR p_action IS NULL THEN RAISE EXCEPTION 'Invalid simulation action' USING ERRCODE='22023'; END IF;
 IF jsonb_typeof(p_payload->'payment_id') IS DISTINCT FROM 'string' OR coalesce(p_payload->>'payment_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 OR jsonb_typeof(p_payload->'webhook_id') IS DISTINCT FROM 'string' OR length(coalesce(p_payload->>'webhook_id','')) NOT BETWEEN 1 AND 200
 OR jsonb_typeof(p_payload->'body_sha256') IS DISTINCT FROM 'string' OR coalesce(p_payload->>'body_sha256','') !~ '^[0-9a-f]{64}$'
 OR jsonb_typeof(p_payload->'amount_minor') IS DISTINCT FROM 'number' OR coalesce(p_payload->>'amount_minor','') !~ '^[0-9]{1,16}$'
 OR jsonb_typeof(p_payload->'currency') IS DISTINCT FROM 'string' OR p_payload->>'currency'<>'USD'
 OR jsonb_typeof(p_payload->'occurred_at') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid simulation facts' USING ERRCODE='22023'; END IF;
 webhook:=p_payload->>'webhook_id'; fingerprint:=p_payload->>'body_sha256'; amount:=(p_payload->>'amount_minor')::bigint; v_currency:=p_payload->>'currency';
 BEGIN occurred:=(p_payload->>'occurred_at')::timestamptz; EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN RAISE EXCEPTION 'Invalid occurrence' USING ERRCODE='22023'; END;
 IF amount NOT BETWEEN 1 AND 9007199254740991 OR occurred IS NULL OR NOT isfinite(occurred) OR occurred>now()+interval '5 minutes' THEN RAISE EXCEPTION 'Invalid simulation amount or time' USING ERRCODE='22023'; END IF;
 -- Match provider record/review lock order before payment row locks.
 PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
 SELECT * INTO p FROM public.payment_logs WHERE id=(p_payload->>'payment_id')::uuid FOR UPDATE;
 SELECT a.partner_id INTO partner FROM public.affiliate_attributions a WHERE a.user_id=p.user_id;
 IF p.id IS NULL OR p.provider<>'dodo' OR p.environment IS DISTINCT FROM 'test_mode' OR left(p.provider_payment_id,10)<>'pilot_sim_' OR p.provider_payment_id IS NULL
 OR (p.provider_checkout_session_id IS NOT NULL AND left(p.provider_checkout_session_id,10)<>'pilot_sim_') OR p.affiliate_fact_required
 OR NOT EXISTS(SELECT 1 FROM private.affiliate_pilot_members WHERE user_id=p.user_id AND enabled)
 OR partner IS NULL OR NOT EXISTS(SELECT 1 FROM public.affiliate_partners ap JOIN private.affiliate_pilot_members m ON m.user_id=ap.user_id WHERE ap.id=partner AND m.enabled)
 OR p.currency IS DISTINCT FROM 'USD' OR round(p.amount*100)<>p.amount*100 THEN RAISE EXCEPTION 'Outside signed simulation scope' USING ERRCODE='42501'; END IF;
 IF p_action='succeeded' THEN kind:='payment.succeeded'; resource:=p.provider_payment_id;
 ELSE
  kind:=p_payload->>'event_type'; resource:=p_payload->>'provider_event_id';
  IF jsonb_typeof(p_payload->'event_type') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'provider_event_id') IS DISTINCT FROM 'string' OR left(resource,10)<>'pilot_sim_' OR length(resource)>200 OR length(resource)<11
  OR (p_action='refund' AND kind NOT IN ('refund.succeeded','refund.failed'))
  OR (p_action='dispute' AND kind NOT IN ('dispute.opened','dispute.challenged','dispute.accepted','dispute.cancelled','dispute.expired','dispute.won','dispute.lost')) THEN RAISE EXCEPTION 'Invalid resource event' USING ERRCODE='22023'; END IF;
 END IF;
 v_normalized:=jsonb_build_object('payment_id',p.id,'action',p_action,'event_type',kind,'resource_id',resource,'amount_minor',amount,'currency',v_currency,'occurred_at',occurred);
 SELECT * INTO previous FROM private.affiliate_pilot_simulation_deliveries WHERE webhook_id=webhook;
 IF FOUND THEN
  IF previous.body_sha256<>fingerprint OR previous.normalized IS DISTINCT FROM v_normalized THEN RAISE EXCEPTION 'Simulation webhook conflict' USING ERRCODE='22023'; END IF;
  RETURN previous.result||jsonb_build_object('duplicate',true);
 END IF;
 IF EXISTS(SELECT 1 FROM private.affiliate_pilot_simulation_deliveries d WHERE d.resource_id=resource AND d.payment_id<>p.id)
 OR EXISTS(SELECT 1 FROM private.affiliate_pilot_simulation_deliveries d WHERE d.resource_id=resource AND d.event_type=kind AND d.normalized IS DISTINCT FROM v_normalized)
 OR (kind IN ('dispute.accepted','dispute.cancelled','dispute.expired','dispute.won','dispute.lost') AND EXISTS(SELECT 1 FROM private.affiliate_pilot_simulation_deliveries d WHERE d.resource_id=resource AND d.event_type IN ('dispute.accepted','dispute.cancelled','dispute.expired','dispute.won','dispute.lost') AND d.event_type<>kind)) THEN RAISE EXCEPTION 'Simulation resource conflict' USING ERRCODE='22023'; END IF;
 SELECT * INTO previous FROM private.affiliate_pilot_simulation_deliveries d WHERE d.resource_id=resource AND d.event_type=kind ORDER BY created_at LIMIT 1;
 IF FOUND THEN response:=previous.result||jsonb_build_object('duplicate',true);
 ELSE
  IF p_action='succeeded' THEN
   IF amount<>p.amount*100 OR (p.provider_amount IS NOT NULL AND p.provider_amount IS DISTINCT FROM p.amount) OR (p.provider_currency IS NOT NULL AND p.provider_currency IS DISTINCT FROM v_currency)
   OR p.status IS DISTINCT FROM 'pending' OR p.fulfillment_status<>'pending' OR p.provider_paid_at IS NOT NULL OR p.credited_at IS NOT NULL THEN RAISE EXCEPTION 'Simulation success does not match pending order' USING ERRCODE='22023'; END IF;
   -- Status projection only: never complete_dodo_payment or any credit mutation.
   UPDATE public.payment_logs SET status='completed',fulfillment_status='fulfilled',provider_paid_at=occurred,provider_amount=p.amount,provider_currency=v_currency,updated_at=now() WHERE id=p.id;
   PERFORM public.capture_affiliate_commission(p.id);
   response:=jsonb_build_object('simulation',true,'payment_id',p.id,'state','completed','credits_granted',false);
  ELSE
   IF p.status IS DISTINCT FROM 'completed' OR p.fulfillment_status<>'fulfilled' OR p.provider_paid_at IS NULL OR occurred<p.provider_paid_at OR amount>p.amount*100 THEN RAISE EXCEPTION 'Simulation event does not match completed order' USING ERRCODE='22023'; END IF;
   response:=public.record_affiliate_provider_event_v2('test_mode',webhook,kind,p.provider_payment_id,resource,amount,v_currency,occurred)||jsonb_build_object('simulation',true,'payment_id',p.id,'credits_granted',false);
  END IF;
 END IF;
 INSERT INTO private.affiliate_pilot_simulation_deliveries(webhook_id,body_sha256,payment_id,event_type,resource_id,normalized,result,actor_id) VALUES(webhook,fingerprint,p.id,kind,resource,v_normalized,response,p_actor_id);
 INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,'pilot_simulation_event',jsonb_build_object('payment_id',p.id,'event_type',kind,'simulation',true));
 RETURN response;
END $$;
REVOKE ALL ON FUNCTION public.affiliate_pilot_simulate(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_pilot_simulate(uuid,text,jsonb) TO service_role;
