-- Named Staging only. Explicit dates avoid same-transaction now()/clock_timestamp() ambiguity.
BEGIN;
DO $$
DECLARE
 hold_request uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); terminated_user uuid:=gen_random_uuid(); suspended_user uuid:=gen_random_uuid(); buyer1 uuid:=gen_random_uuid(); buyer2 uuid:=gen_random_uuid();
 pt uuid:=gen_random_uuid(); ps uuid:=gen_random_uuid(); oldpay uuid:=gen_random_uuid(); newpay uuid:=gen_random_uuid(); suspendedpay uuid:=gen_random_uuid(); p_event uuid; n text:=upper(substr(gen_random_uuid()::text,1,8)); r jsonb;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (a,a||'@example.invalid',now(),now(),'{}'),(terminated_user,terminated_user||'@example.invalid',now(),now(),'{}'),(suspended_user,suspended_user||'@example.invalid',now(),now(),'{}'),(buyer1,buyer1||'@example.invalid',now(),now(),'{}'),(buyer2,buyer2||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id=a;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(pt,terminated_user,'TERM_'||n,'terminated'),(ps,suspended_user,'SUSP_'||n,'suspended');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(buyer1,pt,'TERM_'||n,'link'),(buyer2,ps,'SUSP_'||n,'manual');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,months,effective_at,created_by) VALUES
 (pt,4000,2000,'lifetime',NULL,now()-interval '200 days',a),(ps,4000,2000,'limited',2,now()-interval '200 days',a);
 INSERT INTO private.affiliate_identity_audit(actor_id,partner_id,before_data,after_data,created_at) VALUES
 (a,pt,NULL,'{"status":"active"}',now()-interval '100 days'),
 (a,pt,'{"status":"active"}','{"status":"terminated"}',now()-interval '2 days'),
 (a,ps,NULL,'{"status":"active"}',now()-interval '100 days'),
 (a,ps,'{"status":"active"}','{"status":"suspended"}',now()-interval '10 days');
 IF public.affiliate_partner_status_at(pt,now()-interval '11 days')<>'active' OR public.affiliate_partner_status_at(pt,now()-interval '1 day')<>'terminated' OR public.affiliate_partner_status_at(pt,now()-interval '101 days')<>'pending' THEN RAISE EXCEPTION 'historical status lookup wrong'; END IF;
 -- Facts arriving after termination still reflect the state at their actual payment time.
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at) VALUES
 (oldpay,buyer1,'simulation',100,10,'completed','dodo','test_mode','USD','hist_old_'||n,100,'USD','fulfilled',now()-interval '11 days'),
 (newpay,buyer1,'simulation',100,10,'completed','dodo','test_mode','USD','hist_new_'||n,100,'USD','fulfilled',now()-interval '1 day'),
 (suspendedpay,buyer2,'simulation',100,10,'completed','dodo','test_mode','USD','hist_susp_'||n,100,'USD','fulfilled',now()-interval '5 days');
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=oldpay AND rule_snapshot->>'partner_status_at_payment'='active') THEN RAISE EXCEPTION 'historical earned order lost after termination'; END IF;
 IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=newpay) THEN RAISE EXCEPTION 'post-termination payment earned commission'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=suspendedpay AND state='held' AND rule_snapshot->>'partner_status_at_payment'='suspended') THEN RAISE EXCEPTION 'suspension payment lost'; END IF;
 PERFORM public.affiliate_finance(a,'sync_payments','{}');
 IF (SELECT count(*) FROM public.affiliate_commissions WHERE payment_id=oldpay)<>1 OR EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=newpay) THEN RAISE EXCEPTION 'recovery changed historical status policy'; END IF;
 BEGIN
   PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',suspendedpay,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATION','simulation',true)); RAISE EXCEPTION 'net verification bypassed suspension';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='net verification bypassed suspension' THEN RAISE; END IF; END;
 BEGIN
   PERFORM public.affiliate_finance(a,'release_hold',jsonb_build_object('payment_id',suspendedpay,'evidence','SIMULATED REVIEW','simulation',true)); RAISE EXCEPTION 'still-suspended partner released';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='still-suspended partner released' THEN RAISE; END IF; END;
 UPDATE public.affiliate_partners SET status='active' WHERE id=ps;
 INSERT INTO private.affiliate_identity_audit(actor_id,partner_id,before_data,after_data,created_at) VALUES(a,ps,'{"status":"suspended"}','{"status":"active"}',now()-interval '1 day');
 BEGIN
   PERFORM public.affiliate_finance(a,'release_hold',jsonb_build_object('payment_id',suspendedpay,'simulation',true)); RAISE EXCEPTION 'evidenceless hold release';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='evidenceless hold release' THEN RAISE; END IF; END;
 PERFORM public.record_affiliate_provider_event_v2('test_mode','hist_dispute_'||n,'dispute.opened','hist_susp_'||n,'hist_disp_resource_'||n,10000,'USD',now()-interval '4 days');
 BEGIN
   PERFORM public.affiliate_finance(a,'release_hold',jsonb_build_object('payment_id',suspendedpay,'evidence','SIMULATED REVIEW','simulation',true)); RAISE EXCEPTION 'unresolved dispute released';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='unresolved dispute released' THEN RAISE; END IF; END;
 PERFORM public.record_affiliate_provider_event_v2('test_mode','hist_won_'||n,'dispute.won','hist_susp_'||n,'hist_disp_resource_'||n,10000,'USD',now()-interval '3 days');
 SELECT id INTO p_event FROM public.affiliate_provider_events WHERE webhook_id='hist_won_'||n;
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',p_event,'evidence','SIMULATED WON','simulation',true));
 IF (SELECT state FROM public.affiliate_commissions WHERE payment_id=suspendedpay)<>'held' THEN RAISE EXCEPTION 'dispute resolution bypassed suspension review'; END IF;
 r:=public.affiliate_review_command(a,hold_request,'release_hold',jsonb_build_object('payment_id',suspendedpay,'evidence','SIMULATED REACTIVATION REVIEW','simulation',true));
 IF r->>'code' IS DISTINCT FROM 'HOLD_RELEASED' THEN RAISE EXCEPTION 'hold command did not apply'; END IF;
 r:=public.affiliate_review_command(a,hold_request,'release_hold',jsonb_build_object('payment_id',suspendedpay,'evidence','SIMULATED REACTIVATION REVIEW','simulation',true));
 IF r->>'category' IS DISTINCT FROM 'replayed' THEN RAISE EXCEPTION 'hold command did not replay'; END IF;
 r:=public.affiliate_review_command(a,hold_request,'release_hold',jsonb_build_object('payment_id',suspendedpay,'evidence','SIMULATED CHANGED EVIDENCE','simulation',true));
 IF r->>'code' IS DISTINCT FROM 'REQUEST_CONFLICT' OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=a AND action='release_hold')<>1 THEN RAISE EXCEPTION 'hold replay or conflict modified audit'; END IF;
 IF (SELECT state FROM public.affiliate_commissions WHERE payment_id=suspendedpay)<>'pending_net' THEN RAISE EXCEPTION 'hold not released to net pending'; END IF;
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',suspendedpay,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATED NET','simulation',true));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=suspendedpay AND state='verified' AND commission_minor=3600 AND hold_released_at IS NOT NULL AND rule_snapshot->>'mode'='limited') THEN RAISE EXCEPTION 'reviewed commission not verified or limited logic lost'; END IF;
 r:=public.affiliate_finance(suspended_user,'partner_overview','{}');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'commissions') c WHERE c ? 'hold_release_evidence') THEN RAISE EXCEPTION 'hold evidence leaked'; END IF;
 IF has_function_privilege('authenticated','public.affiliate_partner_status_at(uuid,timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'history helper publicly callable'; END IF;
 RAISE NOTICE 'historical partner status and reviewed hold tests passed';
END $$;
ROLLBACK;
