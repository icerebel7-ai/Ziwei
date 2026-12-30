-- Simulation semantics: first successful payment anchors the term; changes never reset it.
BEGIN;
DO $$
DECLARE
 a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid();
 partner uuid:=gen_random_uuid(); first1 uuid:=gen_random_uuid(); repeat1 uuid:=gen_random_uuid(); first2 uuid:=gen_random_uuid(); repeat2 uuid:=gen_random_uuid(); repeat3 uuid:=gen_random_uuid(); live1 uuid:=gen_random_uuid();
 anchor1 timestamptz:=now()-interval '20 days'; anchor2 timestamptz:=now()-interval '80 days'; n text:=substr(gen_random_uuid()::text,1,8); r jsonb;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (a,a||'@example.invalid',now(),now(),'{}'),(u,u||'@example.invalid',now(),now(),'{}'),(c1,c1||'@example.invalid',now(),now(),'{}'),(c2,c2||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id=a;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner,u,'LIMIT_'||upper(n),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(c1,partner,'LIMIT_'||upper(n),'link'),(c2,partner,'LIMIT_'||upper(n),'manual');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,months,effective_at,created_by) VALUES(partner,4000,2000,'limited',1,now()-interval '200 days',a);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at) VALUES
 (first1,c1,'simulation',100,10,'completed','dodo','test_mode','USD','lim_first1_'||n,100,'USD','fulfilled',anchor1),
 (first2,c2,'simulation',100,10,'completed','dodo','test_mode','USD','lim_first2_'||n,100,'USD','fulfilled',anchor2);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at) VALUES
 (repeat1,c1,'simulation',100,10,'completed','dodo','test_mode','USD','lim_repeat1_'||n,100,'USD','fulfilled',now()-interval '1 day'),
 (repeat2,c2,'simulation',100,10,'completed','dodo','test_mode','USD','lim_repeat2_'||n,100,'USD','fulfilled',now()-interval '1 day');
 IF (SELECT rule_snapshot->>'rate_bps' FROM public.affiliate_commissions WHERE payment_id=repeat1)<>'2000' THEN RAISE EXCEPTION 'in-term repeat missed'; END IF;
 IF (SELECT rule_snapshot->>'rate_bps' FROM public.affiliate_commissions WHERE payment_id=repeat2)<>'0' THEN RAISE EXCEPTION 'expired repeat earned commission'; END IF;
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',repeat1,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATION term evidence','simulation',true));
 IF (SELECT commission_minor FROM public.affiliate_commissions WHERE payment_id=repeat1)<>1800 THEN RAISE EXCEPTION 'limited repeat net incorrect'; END IF;
 PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',repeat2,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',1000,'fx_fee_minor',0,'evidence','SIMULATION expired evidence','simulation',true));
 IF (SELECT commission_minor FROM public.affiliate_commissions WHERE payment_id=repeat2)<>0 THEN RAISE EXCEPTION 'expired repeat produced cash'; END IF;
 -- Historical version predates independent review. New direct writes are denied.
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,months,created_by) VALUES(partner,5000,3000,'limited',2,a);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(repeat3,c2,'simulation',100,10,'completed','dodo','test_mode','USD','lim_repeat3_'||n,100,'USD','fulfilled',now());
 SELECT rule_snapshot INTO r FROM public.affiliate_commissions WHERE payment_id=repeat3;
 IF (r->>'repeat_anchor_at')::timestamptz<>anchor2 OR r->>'rate_bps'<>'0' OR r->>'months'<>'2' OR r->>'policy_status'<>'unconfirmed' THEN RAISE EXCEPTION 'rule change reset term or enabled policy'; END IF;
 IF (SELECT rule_snapshot->>'repeat_bps' FROM public.affiliate_commissions WHERE payment_id=repeat2)<>'2000' THEN RAISE EXCEPTION 'old rule snapshot changed'; END IF;
 -- A test payment does not consume live first-order status. Live net remains impossible.
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
 VALUES(live1,c1,'simulation',100,10,'completed','dodo','live_mode','USD','lim_live_fixture_'||n,100,'USD','fulfilled',now());
 IF (SELECT (rule_snapshot->>'first_order')::boolean FROM public.affiliate_commissions WHERE payment_id=live1) IS DISTINCT FROM true THEN RAISE EXCEPTION 'test consumed live eligibility'; END IF;
 BEGIN
   PERFORM public.affiliate_finance(a,'verify_net',jsonb_build_object('payment_id',live1,'currency','USD','gross_minor',10000,'tax_minor',0,'payment_fee_minor',0,'fx_fee_minor',0,'evidence','SIMULATION not real','simulation',true)); RAISE EXCEPTION 'live net verified';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM='live net verified' THEN RAISE; END IF; END;
 RAISE NOTICE 'limited-repeat simulation tests passed';
END $$;
ROLLBACK;
