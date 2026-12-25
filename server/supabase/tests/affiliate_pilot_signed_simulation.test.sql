-- Isolated Staging only; all fictional records roll back.
BEGIN;
CREATE FUNCTION pg_temp.sim_deny(actor uuid,action text,payload jsonb,expected_state text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE seen text;
BEGIN
 BEGIN PERFORM public.affiliate_pilot_simulate(actor,action,payload);
 EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS seen=RETURNED_SQLSTATE; IF seen=expected_state THEN RETURN; END IF; RAISE; END;
 RAISE EXCEPTION 'Simulation unexpectedly allowed: %',action;
END $$;
DO $$
DECLARE scenario_request uuid:=gen_random_uuid(); scenario jsonb; a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); partner uuid:=gen_random_uuid(); pay uuid:=gen_random_uuid(); livepay uuid:=gen_random_uuid(); foreignpay uuid:=gen_random_uuid(); payload jsonb; refund jsonb; dispute jsonb; result jsonb; credits_before bigint; lots_before bigint; ledger_before bigint; provider_count bigint; event_time timestamptz:=now();
BEGIN
 UPDATE private.affiliate_pilot_settings SET restricted=true WHERE id;
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (a,a||'@example.invalid',now(),now(),'{}'),(b,b||'@example.invalid',now(),now(),'{}'),(outsider,outsider||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles pr SET role='admin' WHERE pr.id=a;
 INSERT INTO private.affiliate_pilot_members(user_id) VALUES(a),(b);
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner,b,'SIM_'||upper(replace(b::text,'-','')),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(a,partner,'SIM_'||upper(replace(b::text,'-','')),'manual');
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status,provider_payment_id) VALUES
 (pay,a,'pilot-simulation',100,10,'dodo','test_mode','USD','pending','pending','pilot_sim_'||pay),
 (livepay,a,'pilot-simulation',100,10,'dodo','live_mode','USD','pending','pending','pilot_sim_'||livepay),
 (foreignpay,outsider,'pilot-simulation',100,10,'dodo','test_mode','USD','pending','pending','pilot_sim_'||foreignpay);
 SELECT sum(credits) INTO credits_before FROM public.profiles WHERE id IN (a,b,outsider);
 SELECT count(*) INTO lots_before FROM public.credit_lots WHERE user_id IN (a,b,outsider);
 SELECT count(*) INTO ledger_before FROM public.credit_ledger WHERE user_id IN (a,b,outsider);
 payload:=jsonb_build_object('payment_id',pay,'webhook_id','pilot_sim_success_'||pay,'body_sha256',repeat('a',64),'amount_minor',10000,'currency','USD','occurred_at',event_time);
 PERFORM pg_temp.sim_deny(outsider,'succeeded',payload,'42501');
 PERFORM pg_temp.sim_deny(b,'succeeded',payload,'42501');
 PERFORM pg_temp.sim_deny(a,'succeeded',payload||jsonb_build_object('payment_id',livepay),'42501');
 PERFORM pg_temp.sim_deny(a,'succeeded',payload||jsonb_build_object('payment_id',foreignpay),'42501');
 PERFORM pg_temp.sim_deny(a,'succeeded',payload||jsonb_build_object('amount_minor',9999),'22023');
 result:=public.affiliate_pilot_simulate(a,'succeeded',payload);
 IF result->>'credits_granted'<>'false' OR (SELECT status FROM public.payment_logs WHERE id=pay)<>'completed' OR (SELECT credited_at FROM public.payment_logs WHERE id=pay) IS NOT NULL THEN RAISE EXCEPTION 'Success projection invalid'; END IF;
 IF (SELECT count(*) FROM public.affiliate_commissions WHERE payment_id=pay)<>1 THEN RAISE EXCEPTION 'Expected exactly one test commission'; END IF;
 result:=public.affiliate_pilot_simulate(a,'succeeded',payload);
 IF result->>'duplicate'<>'true' THEN RAISE EXCEPTION 'Webhook replay not idempotent'; END IF;
 PERFORM pg_temp.sim_deny(a,'succeeded',payload||jsonb_build_object('body_sha256',repeat('b',64)),'22023');
 PERFORM pg_temp.sim_deny(a,'succeeded',payload||jsonb_build_object('amount_minor',9000),'22023');
 result:=public.affiliate_pilot_simulate(a,'succeeded',payload||jsonb_build_object('webhook_id','pilot_sim_success_replay_'||pay,'body_sha256',repeat('b',64)));
 IF result->>'duplicate'<>'true' THEN RAISE EXCEPTION 'Resource replay not idempotent'; END IF;
 refund:=payload||jsonb_build_object('webhook_id','pilot_sim_refund_'||pay,'event_type','refund.succeeded','provider_event_id','pilot_sim_refund_resource_'||pay,'amount_minor',5000,'occurred_at',event_time+interval '1 second');
 PERFORM public.affiliate_pilot_simulate(a,'refund',refund);
 SELECT count(*) INTO provider_count FROM public.affiliate_provider_events WHERE provider_payment_id='pilot_sim_'||pay;
 PERFORM public.affiliate_pilot_simulate(a,'refund',refund||jsonb_build_object('webhook_id','pilot_sim_refund_retry_'||pay));
 IF (SELECT count(*) FROM public.affiliate_provider_events WHERE provider_payment_id='pilot_sim_'||pay)<>provider_count THEN RAISE EXCEPTION 'Resource replay duplicated event'; END IF;
 PERFORM pg_temp.sim_deny(a,'refund',refund||jsonb_build_object('webhook_id','pilot_sim_refund_conflict_'||pay,'amount_minor',4000),'22023');
 dispute:=payload||jsonb_build_object('webhook_id','pilot_sim_dispute_'||pay,'event_type','dispute.lost','provider_event_id','pilot_sim_dispute_resource_'||pay,'occurred_at',event_time+interval '2 seconds');
 PERFORM public.affiliate_pilot_simulate(a,'dispute',dispute);
 PERFORM pg_temp.sim_deny(a,'dispute',dispute||jsonb_build_object('webhook_id','pilot_sim_dispute_conflict_'||pay,'event_type','dispute.won'),'22023');
 scenario:=public.affiliate_remaining_command(a,scenario_request,'pilot_scenario',jsonb_build_object('partner_id',partner));
 IF scenario->>'code' IS DISTINCT FROM 'PILOT_SCENARIO_CREATED' THEN RAISE EXCEPTION 'Scenario command did not apply'; END IF;
 result:=public.affiliate_remaining_command(a,scenario_request,'pilot_scenario',jsonb_build_object('partner_id',partner));
 IF result->>'category' IS DISTINCT FROM 'replayed' OR result->'data' IS DISTINCT FROM scenario->'data' THEN RAISE EXCEPTION 'Scenario command did not replay'; END IF;
 BEGIN
   PERFORM public.affiliate_remaining_command(a,gen_random_uuid(),'pilot_mature',jsonb_build_object('payment_id',scenario->'data'->>'payment_id'));
   RAISE EXCEPTION 'Unverified scenario allowed to mature';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 UPDATE private.affiliate_pilot_members SET enabled=false WHERE user_id=a;
 PERFORM pg_temp.sim_deny(a,'succeeded',payload,'42501');
 IF (SELECT sum(credits) FROM public.profiles WHERE id IN (a,b,outsider))<>credits_before OR (SELECT count(*) FROM public.credit_lots WHERE user_id IN (a,b,outsider))<>lots_before OR (SELECT count(*) FROM public.credit_ledger WHERE user_id IN (a,b,outsider))<>ledger_before THEN RAISE EXCEPTION 'Simulation issued credits'; END IF;
 IF has_function_privilege('anon','public.affiliate_pilot_simulate(uuid,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.affiliate_pilot_simulate(uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Browser can bypass signature gateway'; END IF;
 RAISE NOTICE 'Signed simulation success/refund/dispute, idempotency, conflicts, revocation and zero credit mutation passed';
END $$;
ROLLBACK;
