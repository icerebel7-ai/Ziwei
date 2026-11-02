-- Fictional Staging fixtures; all writes roll back.
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.record_affiliate_provider_event_v2('test_mode','dispute_service_permission_'||gen_random_uuid()::text,'dispute.opened','no-local-payment','permission-'||gen_random_uuid()::text,100,'USD',now());
RESET ROLE;
CREATE FUNCTION pg_temp.dispute_must_reject(a uuid,e uuid,total bigint DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
  PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',e,'simulation',true,'evidence','SIMULATED DISPUTE','cumulative_refunded_gross_minor',total));
 EXCEPTION WHEN raise_exception THEN RETURN;
 END;
 RAISE EXCEPTION 'Unsafe dispute review accepted';
END $$;
DO $$
DECLARE a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid(); partner uuid:=gen_random_uuid(); payments uuid[]:='{}'; payment uuid; token text:=gen_random_uuid()::text; i integer; event_id uuid; terminal_id uuid; t timestamptz:=now()-interval '1 hour';
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (a,a||'@example.invalid',now(),now(),'{}'),(u,u||'@example.invalid',now(),now(),'{}'),(customer,customer||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id=a;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner,u,'DO_'||upper(substr(token,1,8)),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(customer,partner,'DO_'||upper(substr(token,1,8)),'link');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(partner,4000,4000,'lifetime',now()-interval '100 days',a);
 FOR i IN 1..14 LOOP
  payment:=gen_random_uuid();payments:=array_append(payments,payment);
  INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
  VALUES(payment,customer,'simulation',100,10,'completed','dodo','test_mode','USD','do_pay_'||i||token,100,'USD','fulfilled',now()-interval '40 days');
  PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',payment,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'simulation',true,'evidence','SIMULATED NET'));
 END LOOP;
 -- Terminal received/reviewed first, earlier nonterminal delivered late: no permanent freeze.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_won_'||token,'dispute.won','do_pay_1'||token,'do_res_1'||token,10000,'USD',t);
 SELECT id INTO terminal_id FROM public.affiliate_provider_events WHERE webhook_id='do_won_'||token;
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',terminal_id,'simulation',true,'evidence','SIMULATED WON'));
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_open_late_'||token,'dispute.opened','do_pay_1'||token,'do_res_1'||token,10000,'USD',t-interval '1 hour');
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE webhook_id='do_open_late_'||token AND resolved) OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=payments[1] AND state='verified') THEN RAISE EXCEPTION 'Earlier late nonterminal froze reviewed terminal'; END IF;
 -- A newer nonterminal is not explained by the old terminal and remains held.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_new_open_'||token,'dispute.challenged','do_pay_1'||token,'do_res_1'||token,10000,'USD',t+interval '10 minutes');
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',terminal_id,'simulation',true,'evidence','SIMULATED REPLAY'));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=payments[1] AND state='held') OR EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE webhook_id='do_new_open_'||token AND resolved) THEN RAISE EXCEPTION 'Newer nonterminal was incorrectly cleared'; END IF;
 -- Old seven-argument RPC preserves missing occurrence time, never fabricates it.
 PERFORM public.record_affiliate_provider_event('test_mode','do_legacy_'||token,'dispute.won','do_pay_2'||token,'do_res_2'||token,10000,'USD');
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_legacy_'||token;
 PERFORM pg_temp.dispute_must_reject(a,event_id);
 IF EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE id=event_id AND occurred_at IS NOT NULL) THEN RAISE EXCEPTION 'Legacy time fabricated'; END IF;
 -- Same resource across different event types cannot migrate from payment A to B.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_cross_open_'||token,'dispute.opened','do_pay_3'||token,'do_cross_res_'||token,5000,'USD',t);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_cross_won_'||token,'dispute.won','do_pay_4'||token,'do_cross_res_'||token,5000,'USD',t+interval '1 minute');
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_cross_won_'||token;
 PERFORM pg_temp.dispute_must_reject(a,event_id);
 IF (SELECT count(*) FROM public.affiliate_provider_events WHERE provider_event_id='do_cross_res_'||token AND fact_conflict)<>2 OR EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id IN (payments[3],payments[4]) AND state<>'held') THEN RAISE EXCEPTION 'Cross-payment resource facts not frozen'; END IF;
 -- Terminal disagreement is a conflict, regardless of occurrence order.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_term_won_'||token,'dispute.won','do_pay_5'||token,'do_res_5'||token,10000,'USD',t);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_term_lost_'||token,'dispute.lost','do_pay_5'||token,'do_res_5'||token,10000,'USD',t+interval '1 minute');
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_term_lost_'||token;
 PERFORM pg_temp.dispute_must_reject(a,event_id,10000);
 -- A pure loss requires the actual provider loss amount, not an arbitrary cumulative total.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_loss_open_'||token,'dispute.opened','do_pay_6'||token,'do_res_6'||token,5000,'USD',t-interval '1 minute');
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_loss_'||token,'dispute.lost','do_pay_6'||token,'do_res_6'||token,5000,'USD',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_loss_'||token;
 PERFORM pg_temp.dispute_must_reject(a,event_id,0);PERFORM pg_temp.dispute_must_reject(a,event_id,2500);
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',event_id,'simulation',true,'evidence','SIMULATED LOSS','cumulative_refunded_gross_minor',5000));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=payments[6] AND reversed_minor=1800 AND state='verified') OR EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE provider_event_id='do_res_6'||token AND NOT resolved) THEN RAISE EXCEPTION 'Pure loss review not exact'; END IF;
 -- A second distinct loss resource stays held instead of assuming additive amounts.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_loss_second_'||token,'dispute.lost','do_pay_6'||token,'do_res_6_other'||token,5000,'USD',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_loss_second_'||token;
 PERFORM pg_temp.dispute_must_reject(a,event_id,5000);
 -- Missing terminal facts and mismatched amount/currency remain unresolved.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_missing_'||token,'dispute.cancelled','do_pay_7'||token,NULL,NULL,NULL,NULL);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_missing_'||token;PERFORM pg_temp.dispute_must_reject(a,event_id);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_amount_open_'||token,'dispute.opened','do_pay_8'||token,'do_res_8'||token,10000,'USD',t);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_amount_won_'||token,'dispute.won','do_pay_8'||token,'do_res_8'||token,5000,'USD',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_amount_won_'||token;PERFORM pg_temp.dispute_must_reject(a,event_id);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_currency_open_'||token,'dispute.opened','do_pay_9'||token,'do_res_9'||token,10000,'USD',t);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_currency_won_'||token,'dispute.won','do_pay_9'||token,'do_res_9'||token,10000,'EUR',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_currency_won_'||token;PERFORM pg_temp.dispute_must_reject(a,event_id);
 -- Normal chronological opened -> won review releases only the same resource/payment.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_normal_open_'||token,'dispute.opened','do_pay_10'||token,'do_res_10'||token,10000,'USD',t-interval '1 minute');
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_normal_won_'||token,'dispute.won','do_pay_10'||token,'do_res_10'||token,10000,'USD',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_normal_won_'||token;
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',event_id,'simulation',true,'evidence','SIMULATED NORMAL WON'));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=payments[10] AND state='verified') OR EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE provider_event_id='do_res_10'||token AND NOT resolved) THEN RAISE EXCEPTION 'Normal opened to won did not resolve'; END IF;
 -- Occurrence before payment, excessive amount and future time are all held.
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_prepaid_'||token,'dispute.won','do_pay_11'||token,'do_res_11'||token,10000,'USD',now()-interval '50 days');
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_prepaid_'||token;PERFORM pg_temp.dispute_must_reject(a,event_id);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_excess_'||token,'dispute.won','do_pay_12'||token,'do_res_12'||token,10001,'USD',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_excess_'||token;PERFORM pg_temp.dispute_must_reject(a,event_id);
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_future_'||token,'dispute.won','do_pay_13'||token,'do_res_13'||token,10000,'USD',now()+interval '1 day');
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_future_'||token;PERFORM pg_temp.dispute_must_reject(a,event_id);
 -- A terminal cannot silently clear an older delivery whose occurrence time is absent.
 PERFORM public.record_affiliate_provider_event('test_mode','do_untimed_open_'||token,'dispute.opened','do_pay_14'||token,'do_res_14'||token,10000,'USD');
 PERFORM public.record_affiliate_provider_event_v2('test_mode','do_timed_won_'||token,'dispute.won','do_pay_14'||token,'do_res_14'||token,10000,'USD',t);
 SELECT id INTO event_id FROM public.affiliate_provider_events WHERE webhook_id='do_timed_won_'||token;
 PERFORM public.affiliate_finance(a,'review_event',jsonb_build_object('event_id',event_id,'simulation',true,'evidence','SIMULATED TIMED WON'));
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=payments[14] AND state='held') OR EXISTS(SELECT 1 FROM public.affiliate_provider_events WHERE webhook_id='do_untimed_open_'||token AND resolved) THEN RAISE EXCEPTION 'Terminal silently resolved untimed older delivery'; END IF;
 IF has_function_privilege('anon','public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamptz)','EXECUTE') OR has_function_privilege('authenticated','public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'Browser may record timed provider facts'; END IF;
 RAISE NOTICE 'affiliate dispute resource/time/order tests passed';
END $$;
ROLLBACK;
