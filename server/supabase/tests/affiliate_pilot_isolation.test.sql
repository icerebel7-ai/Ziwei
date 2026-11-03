-- Run only on isolated Staging; all fixtures and settings roll back.
BEGIN;
CREATE FUNCTION pg_temp.pilot_deny(actor uuid,kind text,payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
  CASE kind
   WHEN 'identity' THEN PERFORM public.affiliate_identity(actor,payload->>'action',payload-'action');
   WHEN 'finance' THEN PERFORM public.affiliate_finance(actor,payload->>'action',payload-'action');
   WHEN 'reports' THEN PERFORM public.affiliate_reports(actor,payload->>'action',payload-'action');
   WHEN 'fact' THEN PERFORM public.record_affiliate_payment_fact('test_mode','pilot-test',repeat('a',64),'{}');
  END CASE;
 EXCEPTION WHEN insufficient_privilege THEN RETURN; END;
 RAISE EXCEPTION 'Pilot request unexpectedly allowed: %',kind;
END $$;
DO $$
DECLARE a uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); op uuid:=gen_random_uuid(); pay uuid:=gen_random_uuid(); livepay uuid:=gen_random_uuid(); otherpay uuid:=gen_random_uuid(); found_users jsonb; credits_before bigint; result jsonb;
BEGIN
 UPDATE private.affiliate_pilot_settings SET restricted=true WHERE id;
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (a,'pilot-'||a||'@example.invalid',now(),now(),'{}'),(outsider,'pilot-'||outsider||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles pr SET role='admin' WHERE pr.id=a;
 INSERT INTO private.affiliate_pilot_members(user_id) VALUES(a);
 IF NOT private.affiliate_pilot_user(a) OR private.affiliate_pilot_user(outsider) OR private.affiliate_pilot_user(NULL) THEN RAISE EXCEPTION 'Membership boundary failed'; END IF;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(p,a,'PILOT_'||upper(replace(a::text,'-','')),'active');
 BEGIN
  INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(op,outsider,'PILOT_'||upper(replace(outsider::text,'-','')),'active');
  RAISE EXCEPTION 'Foreign partner accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM pg_temp.pilot_deny(outsider,'identity',jsonb_build_object('action','me'));
 PERFORM pg_temp.pilot_deny(a,'identity',jsonb_build_object('action','admin_upsert','user_id',outsider,'code','PILOT_DENIED','status','active'));
 PERFORM pg_temp.pilot_deny(a,'identity',jsonb_build_object('action','prepare_signup'));
 PERFORM pg_temp.pilot_deny(a,'finance',jsonb_build_object('action','sync_payments'));
 PERFORM pg_temp.pilot_deny(a,'finance',jsonb_build_object('action','verify_net','payment_id',gen_random_uuid()));
 PERFORM pg_temp.pilot_deny(a,'fact','{}');
 found_users:=public.affiliate_reports(a,'admin_users',jsonb_build_object('search','pilot-'));
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(found_users->'users') u WHERE NOT private.affiliate_pilot_user((u->>'id')::uuid)) THEN RAISE EXCEPTION 'Search disclosed foreign user'; END IF;
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status,provider_payment_id) VALUES
 (pay,a,'pilot-fixture',1,10,'dodo','test_mode','USD','pending','pending','pilot_sim_'||pay),
 (livepay,a,'pilot-fixture',1,10,'dodo','live_mode','USD','completed','fulfilled','pilot_'||livepay),
 (otherpay,outsider,'pilot-fixture',1,10,'dodo','test_mode','USD','completed','fulfilled','pilot_'||otherpay);
 IF NOT private.affiliate_pilot_payment(pay) OR private.affiliate_pilot_payment(livepay) OR private.affiliate_pilot_payment(otherpay) THEN RAISE EXCEPTION 'Payment eligibility failed'; END IF;
 UPDATE public.payment_logs SET provider_payment_id='real_test_'||pay WHERE id=pay;
 IF private.affiliate_pilot_payment(pay) THEN RAISE EXCEPTION 'Real test order entered pilot'; END IF;
 UPDATE public.payment_logs SET provider_payment_id='pilot_sim_'||pay WHERE id=pay;
 PERFORM public.capture_affiliate_commission(livepay); PERFORM public.capture_affiliate_commission(otherpay);
 PERFORM private.process_affiliate_commission_job(livepay); PERFORM private.process_affiliate_commission_job(otherpay);
 IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id IN (livepay,otherpay)) OR EXISTS(SELECT 1 FROM private.affiliate_commission_jobs WHERE payment_id IN (livepay,otherpay)) THEN RAISE EXCEPTION 'Outside payments created affiliate work'; END IF;
 result:=public.record_affiliate_provider_event_v2('live_mode','pilot-event','refund.succeeded','pilot_'||livepay,NULL,100,'USD',now());
 IF result->>'ignored' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Live provider event accepted'; END IF;
 UPDATE private.affiliate_pilot_members SET enabled=false WHERE user_id=a;
 PERFORM pg_temp.pilot_deny(a,'identity',jsonb_build_object('action','me'));
 IF private.affiliate_pilot_partner(p) THEN RAISE EXCEPTION 'Revoked partner still eligible'; END IF;
 IF has_table_privilege('authenticated','private.affiliate_pilot_members','SELECT') OR has_function_privilege('authenticated','public.affiliate_finance(uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Browser bypass privilege'; END IF;
 RAISE NOTICE 'Pilot membership, target, signed-simulation, capture, search and revocation checks passed';
END $$;
ROLLBACK;
