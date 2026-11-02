-- Fictional fixtures; execute only on isolated Staging. All writes roll back.
BEGIN;
-- Exercise actual service role lookup, not just postgres privileges.
SET LOCAL ROLE service_role;
SELECT private.affiliate_payment_has_unresolved_events('00000000-0000-0000-0000-000000000000'::uuid);
RESET ROLE;
CREATE FUNCTION pg_temp.refund_must_reject(p_admin uuid,p_event uuid,p_total bigint) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    PERFORM public.affiliate_finance(p_admin,'review_event',jsonb_build_object('event_id',p_event,'simulation',true,'evidence','SIMULATED REFUND GUARD','cumulative_refunded_gross_minor',p_total));
  EXCEPTION WHEN raise_exception THEN RETURN;
  END;
  RAISE EXCEPTION 'Unsafe refund review accepted: %',p_total;
END $$;
DO $$
DECLARE a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid(); partner uuid:=gen_random_uuid(); payment uuid:=gen_random_uuid(); commission uuid; event1 uuid; event2 uuid; v_event uuid; token text:=gen_random_uuid()::text; other_payment uuid:=gen_random_uuid(); future_payment uuid:=gen_random_uuid(); failed_payment uuid:=gen_random_uuid();
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (a,a||'@example.invalid',now(),now(),'{}'),(u,u||'@example.invalid',now(),now(),'{}'),(customer,customer||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id=a;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner,u,'RG_'||upper(substr(token,1,8)),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(customer,partner,'RG_'||upper(substr(token,1,8)),'link');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(partner,4000,4000,'lifetime',now()-interval '100 days',a);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(payment,customer,'simulation',100,10,'completed','dodo','test_mode','USD','rg_pay_'||token,100,'USD','fulfilled',now()-interval '40 days');
 SELECT id INTO commission FROM public.affiliate_commissions WHERE payment_id=payment;
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',payment,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'simulation',true,'evidence','SIMULATED NET'));
 PERFORM public.record_affiliate_provider_event('test_mode','rg_1_'||token,'refund.succeeded','rg_pay_'||token,'rg_ref1_'||token,5000,'USD');
 SELECT id INTO event1 FROM public.affiliate_provider_events WHERE webhook_id='rg_1_'||token;
 PERFORM pg_temp.refund_must_reject(a,event1,0);
 PERFORM pg_temp.refund_must_reject(a,event1,2500);
 IF EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE id=event1 AND resolved) OR EXISTS(SELECT 1 FROM public.affiliate_ledger WHERE commission_id=commission AND kind='refund') THEN RAISE EXCEPTION 'Rejected review changed financial state'; END IF;
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',event1,'simulation',true,'evidence','SIMULATED HALF','cumulative_refunded_gross_minor',5000));
 PERFORM public.record_affiliate_provider_event('test_mode','rg_1_dup_'||token,'refund.succeeded','rg_pay_'||token,'rg_ref1_'||token,5000,'USD');
 IF EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE webhook_id='rg_1_dup_'||token AND NOT resolved) OR (SELECT reversed_minor FROM public.affiliate_commissions WHERE id=commission)<>1800 THEN RAISE EXCEPTION 'Exact resource replay changed reversal or re-held reviewed facts'; END IF;
 PERFORM public.record_affiliate_provider_event('test_mode','rg_2_'||token,'refund.succeeded','rg_pay_'||token,'rg_ref2_'||token,5000,'USD');
 SELECT id INTO event2 FROM public.affiliate_provider_events WHERE webhook_id='rg_2_'||token;
 PERFORM pg_temp.refund_must_reject(a,event2,5000);
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',event2,'simulation',true,'evidence','SIMULATED FULL','cumulative_refunded_gross_minor',10000));
 IF (SELECT reversed_minor FROM public.affiliate_commissions WHERE id=commission)<>3600 OR (SELECT count(*) FROM public.affiliate_ledger WHERE commission_id=commission AND kind='refund')<>2 THEN RAISE EXCEPTION 'Distinct partial refunds did not produce exact total reversal'; END IF;
 -- Reviewed refund then a loss dispute cannot be cleared using the already-reversed total.
 PERFORM public.record_affiliate_provider_event('test_mode','rg_loss_'||token,'dispute.lost','rg_pay_'||token,'rg_dispute_'||token,10000,'USD');
 SELECT id INTO v_event FROM public.affiliate_provider_events WHERE webhook_id='rg_loss_'||token;
 PERFORM pg_temp.refund_must_reject(a,v_event,10000);
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE id=commission AND state='held') THEN RAISE EXCEPTION 'Mixed dispute released reviewed refund'; END IF;
 -- Legacy builds may have resolved both facts; the mixture still cannot become payable.
 UPDATE public.affiliate_provider_events SET resolved=true WHERE environment='test_mode' AND provider_payment_id='rg_pay_'||token;
 IF NOT private.affiliate_payment_has_unresolved_events(payment) THEN RAISE EXCEPTION 'Legacy resolved refund/dispute mixture lost its hold'; END IF;
 UPDATE public.affiliate_provider_events SET resolved=false WHERE id=v_event;
 -- A changed payload under an existing webhook is retained separately and re-holds the order.
 PERFORM public.record_affiliate_provider_event('test_mode','rg_2_'||token,'refund.succeeded','rg_pay_'||token,'rg_ref2_'||token,4000,'USD');
 IF NOT EXISTS(SELECT 1 FROM private.affiliate_provider_event_conflicts WHERE webhook_id='rg_2_'||token AND amount_minor=4000) OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE id=commission AND state='held') THEN RAISE EXCEPTION 'Changed webhook conflict was lost'; END IF;
 PERFORM pg_temp.refund_must_reject(a,event2,10000);
 -- Different delivery of the same refund with contradictory amount also persists.
 PERFORM public.record_affiliate_provider_event('test_mode','rg_conflict_'||token,'refund.succeeded','rg_pay_'||token,'rg_ref1_'||token,4999,'USD');
 IF (SELECT count(*) FROM public.affiliate_provider_events WHERE environment='test_mode' AND provider_event_id='rg_ref1_'||token AND fact_conflict)<>3 THEN RAISE EXCEPTION 'Resource conflict delivery was lost'; END IF;
 PERFORM pg_temp.refund_must_reject(a,event1,10000);
 -- Missing ID, amount or currency cannot be cleared, even with zero cumulative input.
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(other_payment,customer,'simulation',100,10,'completed','dodo','test_mode','USD','rg_other_'||token,100,'USD','fulfilled',now());
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',other_payment,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'simulation',true,'evidence','SIMULATED NET'));
 PERFORM public.record_affiliate_provider_event('test_mode','rg_missing_'||token,'refund.succeeded','rg_other_'||token,NULL,NULL,NULL);
 SELECT id INTO v_event FROM public.affiliate_provider_events WHERE webhook_id='rg_missing_'||token;
 PERFORM pg_temp.refund_must_reject(a,v_event,0);
 -- A refund resource cannot be reassigned to another payment; freeze both.
 PERFORM public.record_affiliate_provider_event('test_mode','rg_cross_'||token,'refund.succeeded','rg_other_'||token,'rg_ref1_'||token,5000,'USD');
 IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id IN (payment,other_payment) AND state<>'held') THEN RAISE EXCEPTION 'Cross-payment resource conflict did not freeze both payments'; END IF;
 -- Same webhook can contradict a not-yet-fulfilled payment: capture and verify stay held.
 PERFORM public.record_affiliate_provider_event('test_mode','rg_2_'||token,'refund.succeeded','rg_future_'||token,'rg_ref2_'||token,5000,'USD');
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(future_payment,customer,'simulation',100,10,'completed','dodo','test_mode','USD','rg_future_'||token,100,'USD','fulfilled',now());
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=future_payment AND state='held') THEN RAISE EXCEPTION 'Future capture ignored conflicting payment association'; END IF;
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',future_payment,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'simulation',true,'evidence','SIMULATED NET'));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=future_payment AND state='held') THEN RAISE EXCEPTION 'Net verification released conflicting payment association'; END IF;
 -- refund.failed is normally nonblocking, but contradictory facts still require a hold.
 PERFORM public.record_affiliate_provider_event('test_mode','rg_failed_'||token,'refund.failed','rg_failed_pay_'||token,'rg_failed_ref_'||token,1000,'USD');
 PERFORM public.record_affiliate_provider_event('test_mode','rg_failed_'||token,'refund.failed','rg_failed_pay_'||token,'rg_failed_ref_'||token,2000,'USD');
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(failed_payment,customer,'simulation',100,10,'completed','dodo','test_mode','USD','rg_failed_pay_'||token,100,'USD','fulfilled',now());
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',failed_payment,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'simulation',true,'evidence','SIMULATED NET'));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=failed_payment AND state='held') THEN RAISE EXCEPTION 'Failed refund conflict was released'; END IF;
 UPDATE public.affiliate_commissions SET rule_snapshot=rule_snapshot||jsonb_build_object('partner_status_at_payment','suspended') WHERE payment_id=failed_payment;
 BEGIN
   PERFORM public.affiliate_finance(a,'release_hold',jsonb_build_object('payment_id',failed_payment,'simulation',true,'evidence','SIMULATED HOLD'));
   RAISE EXCEPTION 'Conflict bypassed by suspension release';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM='Conflict bypassed by suspension release' THEN RAISE; END IF;
 END;
 SELECT id INTO v_event FROM public.affiliate_provider_events WHERE webhook_id='rg_failed_'||token;
 PERFORM pg_temp.refund_must_reject(a,v_event,0);
 IF NOT has_schema_privilege('service_role','private','USAGE') OR NOT has_function_privilege('service_role','private.affiliate_payment_has_unresolved_events(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Trusted service cannot use private event helper'; END IF;
 IF has_function_privilege('authenticated','private.affiliate_payment_has_unresolved_events(uuid)','EXECUTE') OR has_function_privilege('anon','private.affiliate_payment_has_unresolved_events(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Browser can call private event helper'; END IF;
 IF has_table_privilege('authenticated','private.affiliate_provider_event_conflicts','SELECT') OR has_function_privilege('authenticated','public.record_affiliate_provider_event(text,text,text,text,text,bigint,text)','EXECUTE') THEN RAISE EXCEPTION 'Browser can access provider facts'; END IF;
 RAISE NOTICE 'affiliate refund fact guard tests passed';
END $$;
ROLLBACK;
