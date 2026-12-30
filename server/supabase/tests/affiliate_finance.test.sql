-- Run only against Ziwei Staging. Fictional fixtures and all changes roll back.
BEGIN;
DO $$
DECLARE
 digest text; reviewer uuid:=gen_random_uuid(); admin_id uuid:=gen_random_uuid(); partner_user uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid();
 v_partner_id uuid:=gen_random_uuid(); v_payment_id uuid:=gen_random_uuid(); payment2 uuid:=gen_random_uuid();
 v_commission_id uuid; v_batch_id uuid; rebuilt_id uuid; v_event_id uuid; review_request uuid:=gen_random_uuid(); batch_request uuid:=gen_random_uuid(); status_request uuid:=gen_random_uuid(); r jsonb; amount bigint; token text:=substr(gen_random_uuid()::text,1,8);
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (reviewer,reviewer||'@example.invalid',now(),now(),'{}'),
 (admin_id,admin_id||'@example.invalid',now(),now(),'{}'),
 (partner_user,partner_user||'@example.invalid',now(),now(),'{}'),
 (outsider,outsider||'@example.invalid',now(),now(),'{}'),
 (customer,customer||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id IN (admin_id,reviewer);
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(v_partner_id,partner_user,'FIN_'||upper(token),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(customer,v_partner_id,'FIN_'||upper(token),'link');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(v_partner_id,4000,2000,'lifetime',now()-interval '100 days',admin_id);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(v_payment_id,customer,'simulation',100,10,'completed','dodo','test_mode','USD','sim_pay_'||token,100,'USD','fulfilled',now()-interval '40 days');
 SELECT c.id INTO v_commission_id FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id;
 -- Qualify ambiguous variables explicitly below; draft entry must exist before fees are known.
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id AND c.net_minor IS NULL AND c.state='pending_net') THEN RAISE EXCEPTION 'missing pending-net commission'; END IF;
 PERFORM public.capture_affiliate_commission(v_payment_id);
 IF (SELECT count(*) FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id)<>1 THEN RAISE EXCEPTION 'duplicate capture'; END IF;
 BEGIN
   PERFORM public.affiliate_finance(outsider,'admin_overview','{}'); RAISE EXCEPTION 'non-admin allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.affiliate_finance(admin_id,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',0,'simulation',true)); RAISE EXCEPTION 'unknown net batched';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='unknown net batched' THEN RAISE; END IF; END;
 BEGIN
   PERFORM public.affiliate_finance(admin_id,'verify_net',jsonb_build_object('payment_id',v_payment_id,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'evidence','SIMULATION')); RAISE EXCEPTION 'missing fx or simulation accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='missing fx or simulation accepted' THEN RAISE; END IF; END;
 PERFORM public.affiliate_finance(admin_id,'verify_net',jsonb_build_object('payment_id',v_payment_id,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATION: fee evidence','simulation',true));
 SELECT c.commission_minor INTO amount FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id;
 IF amount<>3600 THEN RAISE EXCEPTION '40 percent net calculation wrong: %',amount; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id AND c.tax_minor=0 AND c.payment_fee_minor=1000 AND c.fx_fee_minor=0) THEN RAISE EXCEPTION 'fee breakdown not persisted'; END IF;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'summary') v WHERE v->>'currency'='USD' AND (v->>'company_before_aggregate_minor')::bigint=5400 AND v->'final_company_minor'='null'::jsonb) THEN RAISE EXCEPTION 'company provisional retain incorrect'; END IF;
 BEGIN
   PERFORM public.affiliate_finance(admin_id,'verify_net',jsonb_build_object('payment_id',v_payment_id,'simulation',true)); RAISE EXCEPTION 'verified entry rewritten';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='verified entry rewritten' THEN RAISE; END IF; END;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF r#>>'{commissions,0,evidence}' IS NOT NULL THEN RAISE EXCEPTION 'private evidence leaked'; END IF;
 IF (r#>>'{settings,payoutsEnabled}')::boolean THEN RAISE EXCEPTION 'real payouts enabled'; END IF;
 r:=public.affiliate_batch_command(admin_id,batch_request,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',3500,'simulation',true));
 IF r->>'code' IS DISTINCT FROM 'BATCH_CREATED' THEN RAISE EXCEPTION 'batch command did not apply'; END IF;
 r:=public.affiliate_batch_command(admin_id,batch_request,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',3500,'simulation',true));
 IF r->>'category' IS DISTINCT FROM 'replayed' OR (SELECT count(*) FROM public.affiliate_batches WHERE partner_id=v_partner_id)<>1 THEN RAISE EXCEPTION 'batch replay created another batch'; END IF;
 SELECT b.id INTO v_batch_id FROM public.affiliate_batches b WHERE b.partner_id=v_partner_id;
 BEGIN
   PERFORM public.affiliate_finance(admin_id,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','min_amount',0,'partner_id',v_partner_id,'currency','USD','simulation',true)); RAISE EXCEPTION 'duplicate batch allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='duplicate batch allowed' THEN RAISE; END IF; END;
 SELECT x->>'review_digest' INTO STRICT digest FROM jsonb_array_elements(public.affiliate_finance(reviewer,'admin_overview')->'batches') x WHERE x->>'id'=v_batch_id::text;
 r:=public.affiliate_batch_command(reviewer,gen_random_uuid(),'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','approved','expected_status','draft','expected_amount_minor',3599,'simulation',true));
 IF r->>'code' IS DISTINCT FROM 'VERSION_CHANGED' OR r->'data'->>'amountMinor' IS DISTINCT FROM '3600' THEN RAISE EXCEPTION 'stale amount approved'; END IF;
 r:=public.affiliate_batch_command(reviewer,status_request,'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','approved','expected_status','draft','expected_amount_minor',3600,'simulation',true));
 IF r->>'code' IS DISTINCT FROM 'BATCH_STATUS_SAVED' THEN RAISE EXCEPTION 'batch status not applied'; END IF;
 r:=public.affiliate_batch_command(reviewer,status_request,'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','approved','expected_status','draft','expected_amount_minor',3600,'simulation',true));
 IF r->>'category' IS DISTINCT FROM 'replayed' OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=reviewer AND action='batch_status')<>1 THEN RAISE EXCEPTION 'status replay modified audit'; END IF;
 -- A01. Roll back this branch so the same approved fixture also exercises paid refunds.
 BEGIN
   PERFORM public.record_affiliate_provider_event('test_mode','early_'||token,'refund.succeeded','sim_pay_'||token,'refund_'||token,5000,'USD');
   r:=public.affiliate_finance(admin_id,'admin_overview','{}');
   IF NOT EXISTS(SELECT FROM jsonb_array_elements(r->'batches') b WHERE b->>'id'=v_batch_id::text AND b->>'status'='failed')
      OR EXISTS(SELECT FROM public.affiliate_ledger WHERE batch_id=v_batch_id)
      OR NOT EXISTS(SELECT FROM public.affiliate_batch_items WHERE batch_id=v_batch_id)
      OR NOT EXISTS(SELECT FROM public.affiliate_finance_audit WHERE details->>'batch_id'=v_batch_id::text AND details->>'status'='approved')
   THEN RAISE EXCEPTION 'unsent batch not released with approval history'; END IF;
   r:=public.affiliate_batch_command(admin_id,gen_random_uuid(),'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','submitted','expected_status','approved','expected_amount_minor',3600,'simulation',true));
   IF r->>'code' IS DISTINCT FROM 'VERSION_CHANGED' THEN RAISE EXCEPTION 'stale submission allowed'; END IF;
   SELECT id INTO STRICT v_event_id FROM public.affiliate_provider_events WHERE webhook_id='early_'||token;
   PERFORM public.affiliate_review_command(admin_id,review_request,'review_event',jsonb_build_object('event_id',v_event_id,'simulation',true,'evidence','SIMULATED REFUND','cumulative_refunded_gross_minor',5000));
   r:=public.affiliate_finance(partner_user,'partner_overview','{}');
   IF r#>>'{summary,0,eligible_minor}' IS DISTINCT FROM '1800' THEN RAISE EXCEPTION 'wrong refreshed balance'; END IF;
   BEGIN
     PERFORM public.affiliate_batch_command(admin_id,gen_random_uuid(),'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',2000,'simulation',true));
     RAISE EXCEPTION 'below threshold batched';
   EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'No eligible amount or below threshold' THEN RAISE; END IF; END;
   PERFORM public.affiliate_batch_command(admin_id,gen_random_uuid(),'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',1000,'simulation',true));
   PERFORM public.record_affiliate_provider_event('test_mode','early_'||token,'refund.succeeded','sim_pay_'||token,'refund_'||token,5000,'USD');
   SELECT id INTO STRICT rebuilt_id FROM public.affiliate_batches WHERE partner_id=v_partner_id AND status='draft' AND amount_minor=1800;
   SELECT x->>'review_digest' INTO STRICT digest FROM jsonb_array_elements(public.affiliate_finance(reviewer,'admin_overview')->'batches') x WHERE x->>'id'=rebuilt_id::text;
   r:=public.affiliate_batch_command(admin_id,gen_random_uuid(),'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',rebuilt_id,'status','submitted','expected_status','draft','expected_amount_minor',1800,'simulation',true));
   IF r->>'code' IS DISTINCT FROM 'BATCH_TRANSITION_REJECTED' THEN RAISE EXCEPTION 'reapproval bypassed'; END IF;
   r:=public.affiliate_batch_command(reviewer,gen_random_uuid(),'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',rebuilt_id,'status','approved','expected_status','draft','expected_amount_minor',1800,'simulation',true));
   IF r->>'code' IS DISTINCT FROM 'BATCH_STATUS_SAVED' THEN RAISE EXCEPTION 'reapproval failed'; END IF;
   RAISE SQLSTATE 'Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL; END;
 SELECT x->>'review_digest' INTO STRICT digest FROM jsonb_array_elements(public.affiliate_finance(reviewer,'admin_overview')->'batches') x WHERE x->>'id'=v_batch_id::text;
 PERFORM public.affiliate_finance(admin_id,'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','submitted'));
 PERFORM public.affiliate_finance(admin_id,'batch_status',jsonb_build_object('batch_id',v_batch_id,'status','unknown'));
 BEGIN
   PERFORM public.affiliate_finance(admin_id,'batch_status',jsonb_build_object('batch_id',v_batch_id,'status','paid_simulated')); RAISE EXCEPTION 'receiptless confirmation allowed';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'Invalid payout lookup or evidence' THEN RAISE; END IF; END;
 PERFORM public.affiliate_finance(admin_id,'batch_status',jsonb_build_object('batch_id',v_batch_id,'status','paid_simulated','receipt_reference','SIMULATED-RECEIPT',
   'lookup',jsonb_build_object('reference',v_batch_id,'version',1,'result','success','currency','USD','amount_minor',3600)));
 -- A paid commission refund becomes a negative balance, never an automatic debit.
 PERFORM public.record_affiliate_provider_event('test_mode','evt_'||token,'refund.succeeded','sim_pay_'||token,'refund_'||token,5000,'USD');
 PERFORM public.record_affiliate_provider_event('test_mode','evt_'||token,'refund.succeeded','sim_pay_'||token,'refund_'||token,5000,'USD');
 SELECT e.id INTO v_event_id FROM public.affiliate_provider_events e WHERE e.webhook_id='evt_'||token;
 IF (SELECT count(*) FROM public.affiliate_provider_events e WHERE e.webhook_id='evt_'||token)<>1 THEN RAISE EXCEPTION 'event dedupe failed'; END IF;
 r:=public.affiliate_review_command(admin_id,review_request,'review_event',jsonb_build_object('event_id',v_event_id,'simulation',true,'evidence','SIMULATED REFUND','cumulative_refunded_gross_minor',5000));
 IF r->>'code' IS DISTINCT FROM 'EVENT_REVIEWED' THEN RAISE EXCEPTION 'review did not apply'; END IF;
 r:=public.affiliate_review_command(admin_id,review_request,'review_event',jsonb_build_object('event_id',v_event_id,'simulation',true,'evidence','SIMULATED REFUND','cumulative_refunded_gross_minor',5000));
 IF r->>'category' IS DISTINCT FROM 'replayed' THEN RAISE EXCEPTION 'review did not replay'; END IF;
 r:=public.affiliate_review_command(admin_id,review_request,'review_event',jsonb_build_object('event_id',v_event_id,'simulation',true,'evidence','SIMULATED REFUND','cumulative_refunded_gross_minor',6000));
 IF r->>'code' IS DISTINCT FROM 'REQUEST_CONFLICT' OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='review_event')<>1 THEN RAISE EXCEPTION 'refund conflict or replay modified audit'; END IF;
 SELECT c.reversed_minor INTO amount FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'summary') v WHERE v->>'currency'='USD' AND v->'company_before_aggregate_minor'='null'::jsonb) THEN RAISE EXCEPTION 'refund retain incorrectly claimed known'; END IF;
 IF amount<>1800 OR (SELECT count(*) FROM public.affiliate_ledger l WHERE l.commission_id=v_commission_id AND l.kind='refund')<>1 THEN RAISE EXCEPTION 'partial refund reversal incorrect'; END IF;
 -- Future orders follow new rules; the old snapshot remains immutable.
 -- Historical version predates independent review. New direct writes are denied.
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,months,created_by) VALUES(v_partner_id,1000,3000,'lifetime',NULL,admin_id);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(payment2,customer,'simulation',100,10,'completed','dodo','test_mode','USD','sim_pay2_'||token,100,'USD','fulfilled',now());
 IF (SELECT c.rule_snapshot->>'rate_bps' FROM public.affiliate_commissions c WHERE c.payment_id=payment2)<>'3000' THEN RAISE EXCEPTION 'future rule not applied'; END IF;
 IF (SELECT c.rule_snapshot->>'rate_bps' FROM public.affiliate_commissions c WHERE c.payment_id=v_payment_id)<>'4000' THEN RAISE EXCEPTION 'historical snapshot changed'; END IF;
 IF has_function_privilege('authenticated','public.affiliate_finance(uuid,text,jsonb)','EXECUTE') OR has_function_privilege('anon','public.record_affiliate_provider_event(text,text,text,text,text,bigint,text)','EXECUTE') OR has_table_privilege('authenticated','public.affiliate_ledger','SELECT') THEN RAISE EXCEPTION 'browser finance privileges'; END IF;
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(gen_random_uuid(),customer,'simulation',100,10,'completed','dodo','test_mode','JPY','sim_jpy_'||token,1,'JPY','fulfilled',now());
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions c WHERE c.partner_id=v_partner_id AND c.currency='JPY' AND c.gross_minor IS NULL AND c.state='held') THEN RAISE EXCEPTION 'unsupported currency was converted'; END IF;
 BEGIN
   PERFORM public.affiliate_finance(admin_id,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','min_amount',0,'partner_id',v_partner_id,'currency','JPY','simulation',true)); RAISE EXCEPTION 'unsupported currency batched';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='unsupported currency batched' THEN RAISE; END IF; END;
 RAISE NOTICE 'affiliate finance core tests passed';
END $$;
ROLLBACK;
