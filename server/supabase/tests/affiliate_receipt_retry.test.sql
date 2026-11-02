-- Isolated staging: fixtures and assertions roll back.
BEGIN;
CREATE FUNCTION pg_temp.expect_denied(actor uuid, action text, payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN PERFORM public.affiliate_receipts(actor,action,payload); EXCEPTION WHEN insufficient_privilege THEN RETURN; END;
 RAISE EXCEPTION 'Unauthorized action accepted: %',action;
END $$;
CREATE FUNCTION pg_temp.expect_invalid(actor uuid, action text, payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN PERFORM public.affiliate_receipts(actor,action,payload); EXCEPTION WHEN invalid_parameter_value THEN RETURN; END;
 RAISE EXCEPTION 'Invalid action accepted: %',action;
END $$;
DO $$
DECLARE a uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); partner uuid:=gen_random_uuid();
 batch uuid:=gen_random_uuid(); batch2 uuid:=gen_random_uuid(); key uuid:=gen_random_uuid(); abandoned_key uuid:=gen_random_uuid(); v_id uuid; legacy uuid; payload jsonb; first_result jsonb; next_result jsonb;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
  (a,a||'@example.invalid',now(),now(),'{}'),(other,other||'@example.invalid',now(),now(),'{}'),(own,own||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles pr SET role='admin' WHERE pr.id IN (a,other);
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES(partner,own,'RT_'||upper(replace(partner::text,'-','')),'active');
 INSERT INTO public.affiliate_batches(id,partner_id,currency,amount_minor,status,simulation,created_by) VALUES(batch,partner,'USD',100,'draft',true,a),(batch2,partner,'USD',101,'failed',true,a);
 payload:=jsonb_build_object('batch_id',batch,'request_id',key,'mime','application/pdf','size',10,'sha256',repeat('a',64));
 first_result:=public.affiliate_receipts(a,'reserve',payload); v_id:=(first_result->>'receipt_id')::uuid;
 next_result:=public.affiliate_receipts(a,'reserve',payload);
 IF first_result IS DISTINCT FROM next_result OR next_result->>'status'<>'pending' THEN RAISE EXCEPTION 'Retry changed pending reservation'; END IF;
 IF (SELECT count(*) FROM public.affiliate_simulation_receipts r WHERE r.created_by=a AND r.request_id=key)<>1 THEN RAISE EXCEPTION 'Duplicate reservation'; END IF;
 PERFORM pg_temp.expect_invalid(a,'reserve',payload||jsonb_build_object('sha256',repeat('b',64)));
 PERFORM pg_temp.expect_invalid(a,'reserve',payload||jsonb_build_object('size',11));
 PERFORM pg_temp.expect_invalid(a,'reserve',payload||jsonb_build_object('batch_id',batch2));
 PERFORM pg_temp.expect_invalid(a,'reserve',payload||jsonb_build_object('mime','image/png'));
 PERFORM pg_temp.expect_invalid(a,'reserve',payload||jsonb_build_object('request_id','bad'));
 PERFORM pg_temp.expect_denied(own,'reserve',payload);
 UPDATE public.affiliate_simulation_receipts r SET created_at=now()-interval '2 hours' WHERE r.id=v_id;
 PERFORM public.affiliate_receipts(a,'complete',jsonb_build_object('receipt_id',v_id));
 PERFORM public.affiliate_receipts(a,'complete',jsonb_build_object('receipt_id',v_id));
 next_result:=public.affiliate_receipts(a,'reserve',payload);
 IF (next_result->>'receipt_id')::uuid<>v_id OR next_result->>'status'<>'ready' THEN RAISE EXCEPTION 'Ready retry changed receipt'; END IF;
 IF (SELECT count(*) FROM public.affiliate_finance_audit au WHERE au.action='receipt_complete' AND au.details->>'receipt_id'=v_id::text)<>1 THEN RAISE EXCEPTION 'Duplicate completion audit'; END IF;
 UPDATE public.profiles pr SET role='user' WHERE pr.id=a;
 PERFORM pg_temp.expect_denied(a,'reserve',payload);
 PERFORM pg_temp.expect_denied(a,'complete',jsonb_build_object('receipt_id',v_id));
 UPDATE public.profiles pr SET role='admin' WHERE pr.id=a;
 next_result:=public.affiliate_receipts(other,'reserve',payload);
 IF (next_result->>'receipt_id')::uuid=v_id THEN RAISE EXCEPTION 'Different actor shared request'; END IF;
 PERFORM pg_temp.expect_denied(other,'complete',jsonb_build_object('receipt_id',v_id));
 next_result:=public.affiliate_receipts(a,'reserve',payload||jsonb_build_object('request_id',abandoned_key));
 PERFORM public.affiliate_receipts(a,'abandon',jsonb_build_object('receipt_id',next_result->>'receipt_id'));
 PERFORM pg_temp.expect_invalid(a,'reserve',payload||jsonb_build_object('request_id',abandoned_key));
 -- Existing unkeyed records keep their old behavior unless a trusted caller
 -- explicitly opts into legacy recovery after checking storage integrity.
 next_result:=public.affiliate_receipts(a,'reserve',payload-'request_id'); legacy:=(next_result->>'receipt_id')::uuid;
 UPDATE public.affiliate_simulation_receipts r SET created_at=now()-interval '2 hours' WHERE r.id=legacy;
 PERFORM pg_temp.expect_invalid(a,'complete',jsonb_build_object('receipt_id',legacy));
 PERFORM public.affiliate_receipts(a,'complete',jsonb_build_object('receipt_id',legacy,'recover_legacy',true));
 PERFORM pg_temp.expect_invalid(a,'complete',jsonb_build_object('receipt_id',legacy,'recover_legacy',true));
 IF (SELECT b.status FROM public.affiliate_batches b WHERE b.id=batch)<>'draft' OR (SELECT b.amount_minor FROM public.affiliate_batches b WHERE b.id=batch)<>100 THEN RAISE EXCEPTION 'Receipt altered batch'; END IF;
 IF has_function_privilege('authenticated','public.affiliate_receipts(uuid,text,jsonb)','EXECUTE') OR has_function_privilege('anon','public.affiliate_receipts(uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Browser can call RPC directly'; END IF;
 RAISE NOTICE 'idempotency, binding, legacy, revocation and state assertions passed';
END $$;
ROLLBACK;
