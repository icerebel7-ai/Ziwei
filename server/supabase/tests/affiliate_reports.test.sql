-- Isolated Staging only; fictional fixtures and all writes roll back.
BEGIN;
CREATE FUNCTION pg_temp.report_must_deny(a uuid,action text,payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN PERFORM public.affiliate_reports(a,action,payload);
 EXCEPTION WHEN insufficient_privilege THEN RETURN; END;
 RAISE EXCEPTION 'Unauthorized report request was accepted: %',action;
END $$;
DO $$
DECLARE
 admin_id uuid:=gen_random_uuid(); owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
 search_target uuid:=gen_random_uuid(); search_other uuid:=gen_random_uuid(); extra uuid;
 partner_a uuid:=gen_random_uuid(); partner_b uuid:=gen_random_uuid(); payment_a uuid:=gen_random_uuid(); payment_b uuid:=gen_random_uuid();
 commission_a uuid:=gen_random_uuid(); commission_b uuid:=gen_random_uuid(); ledger_a uuid:=gen_random_uuid(); ledger_refund uuid:=gen_random_uuid(); ledger_b uuid:=gen_random_uuid();
 batch_a uuid:=gen_random_uuid(); batch_b uuid:=gen_random_uuid(); legacy_batch uuid:=gen_random_uuid(); replacement_batch uuid;
 marker text:=replace(gen_random_uuid()::text,'-',''); r jsonb; original_items jsonb; i integer;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 (admin_id,admin_id||'@example.invalid',now(),now(),'{}'),(owner_a,owner_a||'@example.invalid',now(),now(),'{}'),
 (owner_b,owner_b||'@example.invalid',now(),now(),'{}'),(outsider,outsider||'@example.invalid',now(),now(),'{}'),
 (search_target,search_target||'@example.invalid',now(),now(),'{}'),(search_other,search_other||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles SET role='admin' WHERE id=admin_id;
 UPDATE public.profiles SET full_name=marker||'_%'||chr(92)||'end' WHERE id=search_target;
 UPDATE public.profiles SET full_name=marker||'abcOTHERend' WHERE id=search_other;
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner_a,owner_a,'RA_'||upper(substr(marker,1,12)),'active'),(partner_b,owner_b,'RB_'||upper(substr(marker,1,12)),'active');
 INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status) VALUES
 (payment_a,owner_a,'report-simulation',100,10,'dodo','test_mode','USD','pending','pending'),
 (payment_b,owner_b,'report-simulation',100,10,'dodo','test_mode','USD','pending','pending');
 INSERT INTO public.affiliate_commissions(id,payment_id,partner_id,environment,currency,gross_minor,net_minor,commission_minor,reversed_minor,refunded_gross_minor,state,simulation,rule_snapshot,paid_at,mature_at,evidence) VALUES
 (commission_a,payment_a,partner_a,'test_mode','USD',9007199254740991,9007199254740991,9007199254740991,1,1,'verified',true,'{"rate_bps":10000,"first_order":true,"mode":"lifetime"}',now()-interval '40 days',now()-interval '10 days','PRIVATE_EVIDENCE_SENTINEL'),
 (commission_b,payment_b,partner_b,'test_mode','USD',1,1,1,0,0,'verified',true,'{"rate_bps":10000,"first_order":true,"mode":"lifetime"}',now()-interval '40 days',now()-interval '10 days','OTHER_PRIVATE_EVIDENCE');
 INSERT INTO public.affiliate_batches(id,partner_id,currency,amount_minor,status,simulation,created_by,receipt_reference) VALUES
 (batch_a,partner_a,'USD',9007199254740990,'draft',true,admin_id,'SIMULATED-REFERENCE'),
 (batch_b,partner_b,'USD',1,'draft',true,admin_id,NULL),
 (legacy_batch,partner_a,'USD',55,'failed',true,admin_id,NULL);
 INSERT INTO public.affiliate_ledger(id,commission_id,partner_id,currency,delta_minor,kind,source_key,available_at,batch_id,created_at) VALUES
 (ledger_a,commission_a,partner_a,'USD',9007199254740991,'commission',marker||'_commission',now()-interval '1 day',batch_a,now()-interval '2 days'),
 (ledger_refund,commission_a,partner_a,'USD',-1,'refund',marker||'_refund',now()-interval '1 day',batch_a,now()-interval '1 day'),
 (ledger_b,commission_b,partner_b,'USD',1,'commission',marker||'_other',now()-interval '1 day',batch_b,now());
 INSERT INTO public.affiliate_batch_items(batch_id,ledger_id) VALUES(batch_a,ledger_a),(batch_a,ledger_refund),(batch_b,ledger_b);
 r:=public.affiliate_reports(admin_id,'admin_users',jsonb_build_object('search','  '||marker||'_%  '));
 IF jsonb_array_length(r->'users')<>1 OR r#>>'{users,0,id}'<>search_target::text THEN RAISE EXCEPTION 'Search interpreted literal percent/underscore as wildcard'; END IF;
 r:=public.affiliate_reports(admin_id,'admin_users',jsonb_build_object('search',chr(92)||'end'));
 IF jsonb_array_length(r->'users')<>1 OR r#>>'{users,0,id}'<>search_target::text THEN RAISE EXCEPTION 'Search interpreted literal backslash as escape syntax'; END IF;
 r:=public.affiliate_reports(admin_id,'admin_users',jsonb_build_object('search',upper(marker)));
 IF jsonb_array_length(r->'users')<>2 OR NOT (r#>'{users,0}' ? 'email') OR NOT (r#>'{users,0}' ? 'full_name') THEN RAISE EXCEPTION 'Search lost case folding or approved user fields'; END IF;
 FOR i IN 1..25 LOOP
  extra:=gen_random_uuid();
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES(extra,extra||'@example.invalid',now(),now(),'{}');
  UPDATE public.profiles SET full_name=marker||'-limit-'||i WHERE id=extra;
 END LOOP;
 r:=public.affiliate_reports(admin_id,'admin_users',jsonb_build_object('search',marker||'-limit-'));
 IF jsonb_array_length(r->'users')<>20 THEN RAISE EXCEPTION 'User search did not bound results'; END IF;
 BEGIN
  PERFORM public.affiliate_reports(admin_id,'admin_users',jsonb_build_object('search','ab')); RAISE EXCEPTION 'Short search accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.affiliate_reports(admin_id,'admin_users',jsonb_build_object('search',repeat('x',101))); RAISE EXCEPTION 'Long search accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM pg_temp.report_must_deny(owner_a,'admin_users',jsonb_build_object('search',marker));
 PERFORM pg_temp.report_must_deny(outsider,'admin_users',jsonb_build_object('search',marker));
 PERFORM pg_temp.report_must_deny(NULL,'admin_users',jsonb_build_object('search',marker));
 r:=public.affiliate_reports(owner_a,'batch_detail',jsonb_build_object('batch_id',batch_a)); original_items:=r->'items';
 IF r->'composition_complete'<>'true'::jsonb OR jsonb_array_length(r->'items')<>2 OR r#>>'{batch,amount_minor}'<>'9007199254740990'
  OR jsonb_typeof(r#>'{batch,amount_minor}')<>'string' OR r#>>'{items,0,delta_minor}'<>'9007199254740991' OR jsonb_typeof(r#>'{items,0,delta_minor}')<>'string'
  OR r#>>'{items,1,delta_minor}'<>'-1' OR r#>>'{items,0,rule_snapshot,rate_bps}'<>'10000' THEN RAISE EXCEPTION 'Historical report lost exact amounts, ordering or original rule snapshot'; END IF;
 IF r::text LIKE '%PRIVATE_EVIDENCE%' OR r#>'{batch}' ? 'created_by' OR r#>'{items,0}' ? 'user_id' OR r#>'{items,0}' ? 'evidence' THEN RAISE EXCEPTION 'Report leaked private evidence or identities'; END IF;
 IF public.affiliate_reports(admin_id,'batch_detail',jsonb_build_object('batch_id',batch_a))->'items' IS DISTINCT FROM original_items THEN RAISE EXCEPTION 'Admin and owner statements differ'; END IF;
 PERFORM pg_temp.report_must_deny(owner_b,'batch_detail',jsonb_build_object('batch_id',batch_a));
 PERFORM pg_temp.report_must_deny(owner_a,'batch_detail',jsonb_build_object('batch_id',batch_b));
 PERFORM pg_temp.report_must_deny(outsider,'batch_detail',jsonb_build_object('batch_id',batch_a));
 PERFORM pg_temp.report_must_deny(NULL,'batch_detail',jsonb_build_object('batch_id',batch_a));
 PERFORM pg_temp.report_must_deny(owner_a,'batch_detail',jsonb_build_object('batch_id',gen_random_uuid()));
 -- A failed batch releases reservations, but its statement must stay unchanged.
 UPDATE public.profiles SET role='admin' WHERE id=search_other;
 PERFORM public.affiliate_finance(search_other,'batch_status',jsonb_build_object('batch_id',batch_a,'status','failed','receipt_reference','Synthetic return'));
 IF EXISTS(SELECT 1 FROM public.affiliate_ledger WHERE batch_id=batch_a) THEN RAISE EXCEPTION 'Fixture failure did not release reservations'; END IF;
 r:=public.affiliate_reports(owner_a,'batch_detail',jsonb_build_object('batch_id',batch_a));
 IF r->'items' IS DISTINCT FROM original_items OR r->'composition_complete'<>'true'::jsonb OR r#>>'{batch,status}'<>'failed' THEN RAISE EXCEPTION 'Released batch history was reconstructed from mutable assignments'; END IF;
 PERFORM public.affiliate_finance(admin_id,'create_batch',jsonb_build_object('cutoff_at',now(),'arrival_evidence','Synthetic deposit','partner_id',partner_a,'currency','USD','simulation',true,'min_amount',0));
 SELECT id INTO replacement_batch FROM public.affiliate_batches WHERE partner_id=partner_a AND status='draft';
 IF replacement_batch IS NULL OR replacement_batch=batch_a OR public.affiliate_reports(owner_a,'batch_detail',jsonb_build_object('batch_id',batch_a))->'items' IS DISTINCT FROM original_items THEN RAISE EXCEPTION 'Re-reserving ledger rows changed the failed batch statement'; END IF;
 r:=public.affiliate_reports(owner_a,'batch_detail',jsonb_build_object('batch_id',legacy_batch));
 IF r->'composition_complete'<>'false'::jsonb OR r->'items'<>'[]'::jsonb THEN RAISE EXCEPTION 'Missing legacy composition was fabricated'; END IF;
 -- Damaged associations remain incomplete and must not disclose another partner's rows.
 INSERT INTO public.affiliate_batch_items(batch_id,ledger_id) VALUES(batch_a,ledger_b);
 r:=public.affiliate_reports(owner_a,'batch_detail',jsonb_build_object('batch_id',batch_a));
 IF r->'composition_complete'<>'false'::jsonb OR r->'items' IS DISTINCT FROM original_items OR r::text LIKE '%'||payment_b::text||'%' THEN RAISE EXCEPTION 'Foreign ledger association leaked partner data or appeared complete'; END IF;
 DELETE FROM public.affiliate_batch_items WHERE batch_id=batch_a AND ledger_id=ledger_b;
 UPDATE public.affiliate_ledger SET currency='EUR' WHERE id=ledger_refund;
 r:=public.affiliate_reports(admin_id,'batch_detail',jsonb_build_object('batch_id',batch_a));
 IF r->'composition_complete'<>'false'::jsonb OR jsonb_array_length(r->'items')<>1 THEN RAISE EXCEPTION 'Mismatched currency was accepted as complete'; END IF;
 UPDATE public.affiliate_ledger SET currency='USD' WHERE id=ledger_refund;
 UPDATE public.affiliate_partners SET status='terminated' WHERE id=partner_a;
 r:=public.affiliate_reports(owner_a,'batch_detail',jsonb_build_object('batch_id',batch_a));
 IF r->'composition_complete'<>'true'::jsonb THEN RAISE EXCEPTION 'Terminated owner lost read-only historical access'; END IF;
 UPDATE public.profiles SET role='user' WHERE id=admin_id;
 PERFORM pg_temp.report_must_deny(admin_id,'admin_users',jsonb_build_object('search',marker));
 PERFORM pg_temp.report_must_deny(admin_id,'batch_detail',jsonb_build_object('batch_id',batch_a));
 UPDATE public.profiles SET role='admin' WHERE id=admin_id;
 PERFORM set_config('ziwei.reports_actor',admin_id::text,true);
 PERFORM set_config('ziwei.reports_batch',batch_a::text,true);
 IF has_function_privilege('authenticated','public.affiliate_reports(uuid,text,jsonb)','EXECUTE') OR has_function_privilege('anon','public.affiliate_reports(uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Browser roles can invoke trusted reports directly'; END IF;
 RAISE NOTICE 'affiliate reports search, ownership and historical composition checks passed';
END $$;
SET LOCAL ROLE service_role;
SELECT public.affiliate_reports(current_setting('ziwei.reports_actor')::uuid,'batch_detail',jsonb_build_object('batch_id',current_setting('ziwei.reports_batch')));
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 BEGIN PERFORM public.affiliate_reports(current_setting('ziwei.reports_actor')::uuid,'batch_detail',jsonb_build_object('batch_id',current_setting('ziwei.reports_batch')));
 EXCEPTION WHEN insufficient_privilege THEN RETURN; END;
 RAISE EXCEPTION 'Authenticated browser role bypassed service-only execution';
END $$;
RESET ROLE;
ROLLBACK;
