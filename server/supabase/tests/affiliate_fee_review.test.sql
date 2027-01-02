-- Isolated synthetic A07. Roll back all fixtures.
BEGIN;
DO $$
DECLARE
 admin_id uuid:=gen_random_uuid(); partner_user uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid();
 v_partner_id uuid:=gen_random_uuid(); v_payment_id uuid:=gen_random_uuid();
 payload jsonb; r jsonb; req uuid:=gen_random_uuid(); token text:=substr(gen_random_uuid()::text,1,8);
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (admin_id,admin_id||'@example.invalid',now(),now(),'{}'),
 (partner_user,partner_user||'@example.invalid',now(),now(),'{}'),
 (outsider,outsider||'@example.invalid',now(),now(),'{}'),
 (customer,customer||'@example.invalid',now()-interval '41 days',now()-interval '41 days','{}');
 UPDATE public.profiles SET role='admin' WHERE id=admin_id;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(v_partner_id,partner_user,'FIN_'||upper(token),'active');
 INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(customer,v_partner_id,'FIN_'||upper(token),'link');
 INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) VALUES(v_partner_id,4000,4000,'first_only',now()-interval '100 days',admin_id);
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,provider_paid_at,credited_at)
 VALUES(v_payment_id,customer,'simulation',100,10,'completed','dodo','test_mode','USD','sim_pay_'||token,100,'USD','fulfilled',now()-interval '40 days',now()-interval '40 days');
 payload:=jsonb_build_object('payment_id',v_payment_id,'currency','USD','gross_minor',10000,
   'tax_minor',0,'payment_fee_minor',600,'fx_fee_minor',0,'simulation',true,'evidence','original-ref');
 BEGIN
   PERFORM public.affiliate_verify_net_command(outsider,gen_random_uuid(),payload);
   RAISE EXCEPTION 'unauthorized verification';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.affiliate_verify_net_command(admin_id,gen_random_uuid(),payload-'payment_fee_minor');
   RAISE EXCEPTION 'missing fee accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.affiliate_verify_net_command(admin_id,gen_random_uuid(),payload||'{"currency":"EUR"}');
 IF r#>>'{fieldErrors,currency}' IS DISTINCT FROM 'CURRENCY_MISMATCH' THEN RAISE EXCEPTION 'currency mixed'; END IF;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF r#>>'{commissions,0,state}' IS DISTINCT FROM 'pending_net'
 OR r#>>'{summary,0,eligible_minor}' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'unverified payable'; END IF;
 r:=public.affiliate_verify_net_command(admin_id,gen_random_uuid(),payload);
 IF r->>'category' IS DISTINCT FROM 'applied' THEN RAISE EXCEPTION 'initial verification failed'; END IF;
 r:=public.affiliate_finance(admin_id,'admin_overview','{}');
 SELECT item INTO r FROM jsonb_array_elements(r->'commissions') item WHERE item->>'payment_id'=v_payment_id::text;
 payload:=payload||jsonb_build_object('payment_fee_minor',500,'evidence','corrected-ref',
   'expected_state','verified','expected_version',r->>'review_version','correction',true);
 r:=public.affiliate_verify_net_command(admin_id,req,payload);
 IF r->>'category' IS DISTINCT FROM 'applied' THEN RAISE EXCEPTION 'correction rejected %',r; END IF;
 r:=public.affiliate_finance(partner_user,'partner_overview','{}');
 IF r#>>'{commissions,0,net_minor}' IS DISTINCT FROM '9500'
 OR r#>>'{commissions,0,commission_minor}' IS DISTINCT FROM '3800'
 OR r#>>'{summary,0,eligible_minor}' IS DISTINCT FROM '3800'
 OR r::text LIKE '%-ref%' THEN RAISE EXCEPTION 'incorrect A07 or evidence leaked %',r; END IF;
 r:=public.affiliate_verify_net_command(admin_id,req,payload);
 IF r->>'category' IS DISTINCT FROM 'replayed' THEN RAISE EXCEPTION 'correction not replayed'; END IF;
 r:=public.affiliate_verify_net_command(admin_id,gen_random_uuid(),payload);
 IF r->>'code' IS DISTINCT FROM 'VERSION_CHANGED' THEN RAISE EXCEPTION 'stale correction'; END IF;
 IF (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='correct_net'
   AND details#>>'{before,evidence}'='original-ref' AND details#>>'{after,evidence}'='corrected-ref'
   AND details#>>'{before,commission_minor}'='3760' AND details#>>'{after,commission_minor}'='3800')<>1
 THEN RAISE EXCEPTION 'correction history missing'; END IF;
 payload:=payload||jsonb_build_object('expected_version',(SELECT review_version FROM affiliate_commissions WHERE payment_id=v_payment_id));
 PERFORM public.affiliate_finance(admin_id,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',v_partner_id,'currency','USD','min_amount',0,'simulation',true));
 r:=public.affiliate_verify_net_command(admin_id,gen_random_uuid(),payload||'{"payment_fee_minor":900}');
 IF r->>'category' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'batched correction'; END IF;
END $$;
ROLLBACK;
