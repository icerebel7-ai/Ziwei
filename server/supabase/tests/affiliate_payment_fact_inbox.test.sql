-- Isolated Staging only. All fictional rows, functions and fault injection roll back.
BEGIN;
SET LOCAL timezone='UTC';
CREATE FUNCTION pg_temp.fact_fixture(p_partner uuid,p_suffix text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE u uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES(u,u||'@example.invalid',now()-interval '51 days',now()-interval '51 days','{}');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(u,p_partner,'FACT_TEST','link');
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status,provider_product_id,provider_checkout_session_id,created_at)
 VALUES(p,u,'simulation',100,10,'dodo','test_mode','USD','pending','pending','prod_fact_'||p_suffix,'cs_fact_'||p_suffix,now()-interval '50 days');
 RETURN jsonb_build_object('payload_type','Payment','status','succeeded','payment_id',p,'user_id',u,'package_id','simulation','provider_payment_id','pay_fact_'||p_suffix,'checkout_session_id','cs_fact_'||p_suffix,'product_cart',jsonb_build_array(jsonb_build_object('product_id','prod_fact_'||p_suffix,'quantity',1)),'amount_minor',10000,'currency','USD','occurred_at',to_char(now()-interval '40 days','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
END $$;
CREATE FUNCTION pg_temp.fact_call(p_id text,f jsonb,h text DEFAULT repeat('a',64)) RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.record_affiliate_payment_fact('test_mode',p_id,h,f)
$$;
DO $$
DECLARE a uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); partner_id uuid:=gen_random_uuid(); tag text:=replace(gen_random_uuid()::text,'-',''); f jsonb; g jsonb; result jsonb; p uuid; u uuid; c public.affiliate_commissions%ROWTYPE; definitions text; i integer; bad jsonb; bad_id uuid; original uuid; first_rule uuid; batch uuid;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES(a,a||'@example.invalid',now(),now(),'{}'),(owner_id,owner_id||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id=a;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner_id,owner_id,'PF_'||upper(substr(tag,1,10)),'active');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(partner_id,4000,2000,'lifetime',now()-interval '100 days',a) RETURNING id INTO first_rule;
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(partner_id,9000,9000,'lifetime',now()-interval '30 days',a);
 f:=pg_temp.fact_fixture(partner_id,tag||'_normal'); p:=(f->>'payment_id')::uuid;u:=(f->>'user_id')::uuid;
 result:=pg_temp.fact_call(tag||'_normal',f||jsonb_build_object('customer',jsonb_build_object('email','never-persist@example.invalid'),'card_number','never-persist'));
 IF result->>'result'<>'fulfilled' THEN RAISE EXCEPTION 'Expected valid fact to fulfill: %',result; END IF;
 SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=p;
 IF c.id IS NULL OR c.rule_snapshot->>'rule_id'<>first_rule::text OR c.rule_snapshot->>'rate_bps'<>'4000' OR c.paid_at<>(f->>'occurred_at')::timestamptz OR c.mature_at<>(f->>'occurred_at')::timestamptz+interval '30 days' THEN RAISE EXCEPTION 'Payment occurrence did not freeze old rules and maturity'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.payment_logs WHERE id=p AND provider_paid_at=(f->>'occurred_at')::timestamptz AND credited_at>provider_paid_at+interval '30 days') THEN RAISE EXCEPTION 'Provider paid time and credit grant time were conflated'; END IF;
 IF EXISTS(SELECT 1 FROM private.affiliate_payment_inbox WHERE payment_id=p AND (normalized_fact ? 'customer' OR normalized_fact ? 'card_number')) THEN RAISE EXCEPTION 'PII leaked into normalized inbox'; END IF;
 result:=pg_temp.fact_call(tag||'_normal',f,repeat('b',64));
 IF result->>'result'<>'already_processed' OR (SELECT count(*) FROM public.credit_lots WHERE payment_id=p)<>1 OR (SELECT count(*) FROM public.affiliate_commissions WHERE payment_id=p)<>1 OR (SELECT count(*) FROM private.affiliate_payment_receipts r JOIN private.affiliate_payment_inbox e ON e.id=r.inbox_id WHERE e.payment_id=p)<>2 THEN RAISE EXCEPTION 'Semantic replay changed fulfillment or lost body receipt'; END IF;
 -- Different delivery with contradictory financial fields freezes prior fact before validation return.
 result:=pg_temp.fact_call(tag||'_new_variant',f||jsonb_build_object('checkout_session_id','cs_wrong'));
 IF result->>'result'<>'conflict' OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p AND state='held') THEN RAISE EXCEPTION 'New webhook identity variant escaped prior fact conflict'; END IF;
 -- Unknown time grants credits but cannot generate a rule snapshot or contaminate a later first order.
 f:=pg_temp.fact_fixture(partner_id,tag||'_unknown'); p:=(f->>'payment_id')::uuid;u:=(f->>'user_id')::uuid;
 result:=pg_temp.fact_call(tag||'_unknown',f||jsonb_build_object('occurred_at',NULL));
 IF result->>'result'<>'awaiting_evidence' OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=u AND credits=10) OR EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p) THEN RAISE EXCEPTION 'Unknown time blocked credits or fabricated a commission'; END IF;
 g:=pg_temp.fact_fixture(partner_id,tag||'_unknown_later'); original:=(g->>'payment_id')::uuid;
 UPDATE public.payment_logs SET user_id=u WHERE id=original;g:=g||jsonb_build_object('user_id',u,'occurred_at',to_char(now()-interval '25 days','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
 result:=pg_temp.fact_call(tag||'_unknown_later',g);
 IF result->>'result'<>'awaiting_evidence' OR EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=original) THEN RAISE EXCEPTION 'Unknown earlier payment used credit time as first-order anchor'; END IF;
 -- A different verified event may supply previously missing occurrence; sync retries dependent jobs.
 result:=pg_temp.fact_call(tag||'_unknown_timed',f);
 PERFORM public.affiliate_finance(a,'sync_payments','{}');
 IF NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p AND paid_at=(f->>'occurred_at')::timestamptz) OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=original AND NOT (rule_snapshot->>'first_order')::boolean) THEN RAISE EXCEPTION 'Timed supplement did not recover dependent first-order jobs'; END IF;
 -- A checkout webhook can race the local session write, then recover from the same immutable event.
 f:=pg_temp.fact_fixture(partner_id,tag||'_race');p:=(f->>'payment_id')::uuid;
 UPDATE public.payment_logs SET provider_checkout_session_id=NULL WHERE id=p;
 result:=pg_temp.fact_call(tag||'_race',f);
 IF result->>'result'<>'reconciliation_required' OR EXISTS(SELECT 1 FROM public.credit_lots WHERE payment_id=p) THEN RAISE EXCEPTION 'Incomplete session bypassed reconciliation'; END IF;
 UPDATE public.payment_logs SET provider_checkout_session_id=f->>'checkout_session_id' WHERE id=p;
 PERFORM public.affiliate_finance(a,'sync_payments','{}');
 IF NOT EXISTS(SELECT 1 FROM public.payment_logs WHERE id=p AND fulfillment_status='fulfilled') OR (SELECT count(*) FROM public.credit_lots WHERE payment_id=p)<>1 THEN RAISE EXCEPTION 'Admin sync did not retry checkout race'; END IF;
 -- Inject a capture-only failure; credits must commit and a durable job must retry.
 f:=pg_temp.fact_fixture(partner_id,tag||'_fault');p:=(f->>'payment_id')::uuid;
 EXECUTE format('CREATE FUNCTION pg_temp.capture_fault() RETURNS trigger LANGUAGE plpgsql AS $fault$ BEGIN IF NEW.payment_id=%L::uuid THEN RAISE EXCEPTION ''fixture capture failure''; END IF; RETURN NEW; END $fault$',p);
 CREATE TRIGGER affiliate_capture_fault BEFORE INSERT ON public.affiliate_commissions FOR EACH ROW EXECUTE FUNCTION pg_temp.capture_fault();
 result:=pg_temp.fact_call(tag||'_fault',f);
 IF result->>'result'<>'fulfilled' OR NOT EXISTS(SELECT 1 FROM public.payment_logs WHERE id=p AND fulfillment_status='fulfilled') OR NOT EXISTS(SELECT 1 FROM private.affiliate_commission_jobs WHERE payment_id=p AND state='pending' AND reason_code='capture_retry' AND last_error_code='P0001') THEN RAISE EXCEPTION 'Capture failure blocked credits or was not durable: %',result; END IF;
 -- Manual holds and unfulfilled payments must not starve a fulfilled capture retry.
 FOR i IN 1..101 LOOP
  bad:=pg_temp.fact_fixture(partner_id,tag||'_queue_'||i);
  INSERT INTO private.affiliate_commission_jobs(payment_id,state,reason_code,updated_at)
  VALUES((bad->>'payment_id')::uuid,CASE WHEN i%2=0 THEN 'awaiting_evidence' ELSE 'pending' END,CASE WHEN i%2=0 THEN 'payment_fact_conflict' ELSE 'fulfillment_retry' END,now()-interval '100 days');
 END LOOP;
 DROP TRIGGER affiliate_capture_fault ON public.affiliate_commissions;
 PERFORM public.affiliate_finance(a,'sync_payments','{}');
 IF (SELECT count(*) FROM public.affiliate_commissions WHERE payment_id=p)<>1 OR (SELECT count(*) FROM public.credit_lots WHERE payment_id=p)<>1 OR NOT EXISTS(SELECT 1 FROM private.affiliate_commission_jobs WHERE payment_id=p AND state='completed' AND attempts=2) THEN RAISE EXCEPTION 'Durable capture retry was not exactly-once'; END IF;
 -- Fulfillment failures are also durable; admin sync replays the trusted inbox fact.
 f:=pg_temp.fact_fixture(partner_id,tag||'_credit_fault');p:=(f->>'payment_id')::uuid;
 EXECUTE format('CREATE FUNCTION pg_temp.credit_fault() RETURNS trigger LANGUAGE plpgsql AS $fault$ BEGIN IF NEW.payment_id=%L::uuid THEN RAISE EXCEPTION ''fixture fulfillment failure''; END IF; RETURN NEW; END $fault$',p);
 CREATE TRIGGER affiliate_credit_fault BEFORE INSERT ON public.credit_lots FOR EACH ROW EXECUTE FUNCTION pg_temp.credit_fault();
 result:=pg_temp.fact_call(tag||'_credit_fault',f);
 IF result->>'result'<>'retry' OR EXISTS(SELECT 1 FROM public.credit_lots WHERE payment_id=p) OR NOT EXISTS(SELECT 1 FROM private.affiliate_payment_inbox WHERE payment_id=p AND state='fulfillment_pending' AND reason_code='fulfillment_retry') OR NOT EXISTS(SELECT 1 FROM private.affiliate_commission_jobs WHERE payment_id=p AND state='pending' AND reason_code='fulfillment_retry' AND last_error_code='P0001') THEN RAISE EXCEPTION 'Fulfillment failure lost trusted fact or partial credits'; END IF;
 DROP TRIGGER affiliate_credit_fault ON public.credit_lots;
 PERFORM public.affiliate_finance(a,'sync_payments','{}');
 IF (SELECT count(*) FROM public.credit_lots WHERE payment_id=p)<>1 OR (SELECT count(*) FROM public.affiliate_commissions WHERE payment_id=p)<>1 THEN RAISE EXCEPTION 'Inbox replay did not recover fulfillment exactly once'; END IF;
 -- An accepted provider identity cannot pay a second customer under a new delivery.
 f:=pg_temp.fact_fixture(partner_id,tag||'_provider_a');original:=(f->>'payment_id')::uuid;
 PERFORM pg_temp.fact_call(tag||'_provider_a',f);
 g:=pg_temp.fact_fixture(partner_id,tag||'_provider_b');p:=(g->>'payment_id')::uuid;g:=g||jsonb_build_object('provider_payment_id',f->>'provider_payment_id');
 result:=pg_temp.fact_call(tag||'_provider_b',g);
 IF result->>'result'<>'conflict' OR EXISTS(SELECT 1 FROM public.credit_lots WHERE payment_id=p) OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=original AND state='held') OR (SELECT count(*) FROM private.affiliate_commission_jobs WHERE payment_id IN (p,original) AND reason_code='payment_fact_conflict')<>2 THEN RAISE EXCEPTION 'Cross-customer provider identity did not hold both sides'; END IF;
 -- Legacy commissions keep their snapshots rather than silently adopting a delayed fact time.
 f:=pg_temp.fact_fixture(partner_id,tag||'_legacy');p:=(f->>'payment_id')::uuid;
 UPDATE public.payment_logs SET status='completed',fulfillment_status='fulfilled',provider_payment_id=f->>'provider_payment_id',provider_amount=100,provider_currency='USD',credited_at=now() WHERE id=p;
 result:=pg_temp.fact_call(tag||'_legacy',f);
 IF result->>'result'<>'awaiting_evidence' OR NOT EXISTS(SELECT 1 FROM private.affiliate_commission_jobs WHERE payment_id=p AND reason_code='payment_ordering_review') OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p AND paid_at=now() AND state='held' AND rule_snapshot->>'rate_bps'='9000') THEN RAISE EXCEPTION 'Delayed legacy fact overwrote old snapshot'; END IF;
 -- The same earlier-payment issue after a later first snapshot is held, never renumbered.
 f:=pg_temp.fact_fixture(partner_id,tag||'_later_first');original:=(f->>'payment_id')::uuid;u:=(f->>'user_id')::uuid;f:=f||jsonb_build_object('occurred_at',to_char(now()-interval '26 days','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
 PERFORM pg_temp.fact_call(tag||'_later_first',f);
 g:=pg_temp.fact_fixture(partner_id,tag||'_earlier_late');p:=(g->>'payment_id')::uuid;UPDATE public.payment_logs SET user_id=u WHERE id=p;g:=g||jsonb_build_object('user_id',u);
 result:=pg_temp.fact_call(tag||'_earlier_late',g);
 IF result->>'result'<>'awaiting_evidence' OR EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p) OR NOT EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=original AND (rule_snapshot->>'first_order')::boolean AND state='held') THEN RAISE EXCEPTION 'Earlier late payment silently renumbered history'; END IF;
 -- Invalid fields are persisted before rejecting; no implicit casts or metadata-only product proof.
 FOR i IN 1..8 LOOP
  f:=pg_temp.fact_fixture(partner_id,tag||'_bad_'||i);p:=(f->>'payment_id')::uuid;
  bad:=CASE i WHEN 1 THEN jsonb_build_object('status','failed') WHEN 2 THEN jsonb_build_object('user_id',gen_random_uuid()) WHEN 3 THEN jsonb_build_object('amount_minor','10000') WHEN 4 THEN jsonb_build_object('amount_minor',true) WHEN 5 THEN jsonb_build_object('amount_minor',9007199254740992::numeric) WHEN 6 THEN jsonb_build_object('product_cart',jsonb_build_array(jsonb_build_object('product_id','prod_wrong','quantity',1))) WHEN 7 THEN jsonb_build_object('product_cart','not-an-array') ELSE jsonb_build_object('currency','JPY') END;
  result:=pg_temp.fact_call(tag||'_bad_'||i,f||bad);
  IF result->>'result'<>'reconciliation_required' OR EXISTS(SELECT 1 FROM public.credit_lots WHERE payment_id=p) OR NOT EXISTS(SELECT 1 FROM private.affiliate_payment_inbox WHERE payment_id=p AND state='reconciliation_required') THEN RAISE EXCEPTION 'Invalid fact bypassed durable reconciliation: %',i; END IF;
 END LOOP;
 f:=pg_temp.fact_fixture(partner_id,tag||'_live');p:=(f->>'payment_id')::uuid;UPDATE public.payment_logs SET environment='live_mode' WHERE id=p;
 result:=public.record_affiliate_payment_fact('live_mode',tag||'_live',repeat('a',64),f);
 IF result->>'result'<>'reconciliation_required' OR EXISTS(SELECT 1 FROM public.credit_lots WHERE payment_id=p) THEN RAISE EXCEPTION 'Live-mode automation was enabled'; END IF;
 result:=public.affiliate_finance(owner_id,'partner_overview','{}');
 IF result->'payment_jobs'<>'[]'::jsonb OR result->'payment_fact_issues'<>'[]'::jsonb THEN RAISE EXCEPTION 'Partner can see private payment diagnostics'; END IF;
 result:=public.affiliate_finance(a,'admin_overview','{}');
 IF jsonb_array_length(result->'payment_jobs')=0 OR jsonb_array_length(result->'payment_fact_issues')=0 THEN RAISE EXCEPTION 'Admin cannot see durable payment diagnostics'; END IF;
 IF has_function_privilege('authenticated','public.record_affiliate_payment_fact(text,text,text,jsonb)','EXECUTE') OR has_function_privilege('anon','private.process_affiliate_commission_job(uuid)','EXECUTE') OR has_table_privilege('authenticated','private.affiliate_payment_inbox','SELECT') OR has_table_privilege('anon','private.affiliate_payment_fact_conflicts','SELECT') THEN RAISE EXCEPTION 'Browser may access payment facts'; END IF;
 RAISE NOTICE 'affiliate payment fact inbox/occurrence/retry tests passed';
END $$;
SET LOCAL ROLE service_role;
SELECT public.record_affiliate_payment_fact('test_mode','service_fact_'||gen_random_uuid()::text,repeat('c',64),'{}');
RESET ROLE;
ROLLBACK;
