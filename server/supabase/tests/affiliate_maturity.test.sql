-- A03. Isolated synthetic PostgreSQL only, unrestricted test fixture.
BEGIN;
DO $$
DECLARE
 digest text; reviewer uuid:=gen_random_uuid(); admin_id uuid:=gen_random_uuid(); partner_user uuid:=gen_random_uuid(); second_customer uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid();
 v_partner_id uuid:=gen_random_uuid(); v_payment_id uuid:=gen_random_uuid(); payment2 uuid:=gen_random_uuid();
 v_batch_id uuid; v_event_id uuid; review_request uuid:=gen_random_uuid(); batch_request uuid:=gen_random_uuid(); r jsonb; token text:=substr(gen_random_uuid()::text,1,8);
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (reviewer,reviewer||'@example.invalid',now(),now(),'{}'),
 (admin_id,admin_id||'@example.invalid',now()-interval '41 days',now(),'{}'),
 (partner_user,partner_user||'@example.invalid',now()-interval '41 days',now(),'{}'),
 (second_customer,second_customer||'@example.invalid',now()-interval '2 days',now(),'{}'),
 (customer,customer||'@example.invalid',now()-interval '41 days',now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id IN (admin_id,reviewer);
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(v_partner_id,partner_user,'FIN_'||upper(token),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(customer,v_partner_id,'FIN_'||upper(token),'link');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(second_customer,v_partner_id,'FIN_'||upper(token),'link');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(v_partner_id,4000,4000,'first_only',now()-interval '100 days',admin_id);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(v_payment_id,customer,'simulation',100,10,'completed','dodo','test_mode','USD','older_'||token,100,'USD','fulfilled',now()-interval '40 days');
 PERFORM public.affiliate_finance(admin_id,'verify_net',jsonb_build_object('payment_id',v_payment_id,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATION: fee evidence','simulation',true));
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(payment2,second_customer,'simulation',100,10,'completed','dodo','test_mode','USD','sim_pay_'||token,100,'USD','fulfilled',now()-interval '1 day');
 PERFORM public.affiliate_finance(admin_id,'verify_net',jsonb_build_object('payment_id',payment2,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATION: fee evidence','simulation',true));
 PERFORM public.record_affiliate_provider_event('test_mode','evt_'||token,'refund.succeeded','sim_pay_'||token,'refund_'||token,5000,'USD');
 SELECT e.id INTO v_event_id FROM public.affiliate_provider_events e WHERE e.webhook_id='evt_'||token;
 r:=public.affiliate_review_command(admin_id,review_request,'review_event',jsonb_build_object('event_id',v_event_id,'simulation',true,'evidence','SIMULATED REFUND','cumulative_refunded_gross_minor',5000));
 IF r->>'code' IS DISTINCT FROM 'EVENT_REVIEWED' THEN RAISE EXCEPTION 'review did not apply'; END IF;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF r#>>'{summary,0,eligible_minor}' IS DISTINCT FROM '3600' THEN
   RAISE EXCEPTION 'A03 expected 3600 eligible, got %',r->'summary';
 END IF;
 r:=public.affiliate_batch_command(admin_id,batch_request,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',3500,'simulation',true));
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF r#>>'{batches,0,amount_minor}' IS DISTINCT FROM '3600' THEN
   RAISE EXCEPTION 'A03 wrong first batch %',r->'batches';
 END IF;
 v_batch_id:=(r#>>'{batches,0,id}')::uuid;
 SELECT x->>'review_digest' INTO STRICT digest FROM jsonb_array_elements(public.affiliate_finance(reviewer,'admin_overview')->'batches') x WHERE x->>'id'=v_batch_id::text;
 PERFORM public.affiliate_finance(reviewer,'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','approved'));
 PERFORM public.affiliate_finance(admin_id,'batch_status',jsonb_build_object('expected_digest',digest,'batch_id',v_batch_id,'status','submitted'));
 PERFORM public.affiliate_finance(admin_id,'batch_status',jsonb_build_object('batch_id',v_batch_id,'status','paid_simulated','receipt_reference','SIMULATED-RECEIPT',
   'lookup',jsonb_build_object('reference',v_batch_id,'version',0,'result','success','currency','USD','amount_minor',3600)));

 -- Advance only the synthetic order clock as in affiliate pilot maturity.
 UPDATE public.affiliate_commissions SET mature_at=now() WHERE payment_id=payment2;
 UPDATE public.affiliate_ledger SET available_at=now()
 WHERE commission_id=(SELECT id FROM public.affiliate_commissions WHERE payment_id=payment2)
   AND kind='commission' AND batch_id IS NULL;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF r#>>'{summary,0,eligible_minor}' IS DISTINCT FROM '1800' THEN
   RAISE EXCEPTION 'A03 expected net 1800 at maturity, got %',r->'summary';
 END IF;
 batch_request:=gen_random_uuid();
 FOR attempt IN 1..2 LOOP
   r:=public.affiliate_batch_command(admin_id,batch_request,'create_batch',
     jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',0,'simulation',true));
   IF r->>'code' IS DISTINCT FROM 'BATCH_CREATED' OR
      (attempt=2 AND r->>'category' IS DISTINCT FROM 'replayed') THEN
     RAISE EXCEPTION 'A03 unexpected command result %',r;
   END IF;
   r:=public.affiliate_finance(partner_user,'partner_overview','{}');
   IF r#>>'{summary,0,eligible_minor}' IS DISTINCT FROM '0'
      OR jsonb_array_length(r->'batches') IS DISTINCT FROM 2
      OR NOT EXISTS(SELECT FROM jsonb_array_elements(r->'batches') b WHERE b->>'amount_minor'='1800') THEN
     RAISE EXCEPTION 'A03 wrong balance or duplicate batch %',r->'batches';
   END IF;
 END LOOP;
END $$;
ROLLBACK;
