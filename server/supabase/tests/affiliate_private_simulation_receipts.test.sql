-- Isolated Staging only. All fixtures and assertions roll back.
BEGIN;
CREATE FUNCTION pg_temp.receipt_deny(actor uuid,action text,payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN PERFORM public.affiliate_receipts(actor,action,payload); EXCEPTION WHEN insufficient_privilege THEN RETURN; END;
 RAISE EXCEPTION 'Unauthorized receipt operation: %',action;
END $$;
CREATE FUNCTION pg_temp.receipt_invalid(actor uuid,action text,payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN PERFORM public.affiliate_receipts(actor,action,payload); EXCEPTION WHEN invalid_parameter_value THEN RETURN; END;
 RAISE EXCEPTION 'Invalid receipt operation accepted: %',action;
END $$;
DO $$
DECLARE a uuid:=gen_random_uuid(); a2 uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 p uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid();
 v_receipt_id uuid; stale uuid; abandoned uuid; r jsonb; h text:=repeat('a',64); initial_status text;
BEGIN
 INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
  (a,a||'@example.invalid',now(),now(),'{}'),(a2,a2||'@example.invalid',now(),now(),'{}'),
  (own,own||'@example.invalid',now(),now(),'{}'),(other,other||'@example.invalid',now(),now(),'{}');
 UPDATE public.profiles pr SET role='admin' WHERE pr.id IN (a,a2);
 INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES
  (p,own,'PR_'||upper(replace(p::text,'-','')),'active'),(p2,other,'PR_'||upper(replace(p2::text,'-','')),'active');
 INSERT INTO public.affiliate_batches(id,partner_id,currency,amount_minor,status,simulation,created_by) VALUES
  (b,p,'USD',100,'draft',true,a),(b2,p2,'USD',100,'draft',true,a);
 SELECT status INTO initial_status FROM public.affiliate_batches ab WHERE ab.id=b;
 PERFORM pg_temp.receipt_deny(NULL,'reserve',jsonb_build_object('batch_id',b));
 PERFORM pg_temp.receipt_deny(own,'reserve',jsonb_build_object('batch_id',b));
 PERFORM pg_temp.receipt_deny(other,'list',jsonb_build_object('batch_id',b));
 PERFORM pg_temp.receipt_deny(a,'list',jsonb_build_object('batch_id',gen_random_uuid()));
 PERFORM pg_temp.receipt_invalid(a,'reserve',jsonb_build_object('batch_id',b,'mime','text/html','size',3,'sha256',h));
 PERFORM pg_temp.receipt_invalid(a,'reserve',jsonb_build_object('batch_id',b,'mime','image/png','size',5242881,'sha256',h));
 PERFORM pg_temp.receipt_invalid(a,'reserve',jsonb_build_object('batch_id',b,'mime','image/png','size',0,'sha256',h));
 PERFORM pg_temp.receipt_invalid(a,'reserve',jsonb_build_object('batch_id',b,'mime','image/png','size','5','sha256',h));
 PERFORM pg_temp.receipt_invalid(a,'reserve',jsonb_build_object('batch_id',b,'mime','image/png','size',5,'sha256',upper(h)));
 r:=public.affiliate_receipts(a,'reserve',jsonb_build_object('batch_id',b,'mime','image/png','size',5,'sha256',h)); v_receipt_id:=(r->>'receipt_id')::uuid;
 IF r->>'object_key'<>'simulation/'||v_receipt_id::text OR r->>'sha256'<>h THEN RAISE EXCEPTION 'Unexpected reserved metadata'; END IF;
 IF jsonb_array_length(public.affiliate_receipts(own,'list',jsonb_build_object('batch_id',b))->'receipts')<>0 THEN RAISE EXCEPTION 'Pending receipt visible'; END IF;
 PERFORM pg_temp.receipt_deny(own,'access',jsonb_build_object('receipt_id',v_receipt_id));
 PERFORM pg_temp.receipt_deny(a2,'complete',jsonb_build_object('receipt_id',v_receipt_id));
 UPDATE public.profiles pr SET role='user' WHERE pr.id=a;
 PERFORM pg_temp.receipt_deny(a,'complete',jsonb_build_object('receipt_id',v_receipt_id));
 UPDATE public.profiles pr SET role='admin' WHERE pr.id=a;
 PERFORM public.affiliate_receipts(a,'complete',jsonb_build_object('receipt_id',v_receipt_id));
 PERFORM pg_temp.receipt_invalid(a,'complete',jsonb_build_object('receipt_id',v_receipt_id));
 PERFORM pg_temp.receipt_invalid(a,'abandon',jsonb_build_object('receipt_id',v_receipt_id));
 r:=public.affiliate_receipts(own,'list',jsonb_build_object('batch_id',b));
 IF jsonb_array_length(r->'receipts')<>1 OR r::text LIKE '%object_key%' THEN RAISE EXCEPTION 'List exposed key or omitted ready receipt'; END IF;
 r:=public.affiliate_receipts(own,'access',jsonb_build_object('receipt_id',v_receipt_id));
 IF r->>'object_key'<>'simulation/'||v_receipt_id::text OR r->>'size'<>'5' THEN RAISE EXCEPTION 'Owner access mismatch'; END IF;
 PERFORM pg_temp.receipt_deny(other,'access',jsonb_build_object('receipt_id',v_receipt_id));
 PERFORM pg_temp.receipt_deny(NULL,'access',jsonb_build_object('receipt_id',v_receipt_id));
 UPDATE public.affiliate_partners ap SET status='terminated' WHERE ap.id=p;
 PERFORM public.affiliate_receipts(own,'access',jsonb_build_object('receipt_id',v_receipt_id));
 UPDATE public.profiles pr SET role='user' WHERE pr.id=a2;
 PERFORM pg_temp.receipt_deny(a2,'access',jsonb_build_object('receipt_id',v_receipt_id));
 IF (SELECT count(*) FROM public.affiliate_finance_audit au WHERE au.action='receipt_access' AND au.details->>'receipt_id'=v_receipt_id::text)<>2 THEN RAISE EXCEPTION 'Access audit missing'; END IF;
 r:=public.affiliate_receipts(a,'reserve',jsonb_build_object('batch_id',b,'mime','application/pdf','size',10,'sha256',h)); stale:=(r->>'receipt_id')::uuid;
 UPDATE public.affiliate_simulation_receipts SET created_at=now()-interval '2 hours' WHERE affiliate_simulation_receipts.id=stale;
 PERFORM pg_temp.receipt_invalid(a,'complete',jsonb_build_object('receipt_id',stale));
 PERFORM public.affiliate_receipts(a,'abandon',jsonb_build_object('receipt_id',stale));
 r:=public.affiliate_receipts(a,'reserve',jsonb_build_object('batch_id',b,'mime','image/jpeg','size',10,'sha256',h)); abandoned:=(r->>'receipt_id')::uuid;
 PERFORM public.affiliate_receipts(a,'abandon',jsonb_build_object('receipt_id',abandoned));
 PERFORM pg_temp.receipt_deny(own,'access',jsonb_build_object('receipt_id',abandoned));
 IF (SELECT status FROM public.affiliate_batches WHERE affiliate_batches.id=b)<>initial_status THEN RAISE EXCEPTION 'Receipt altered batch status'; END IF;
 IF has_table_privilege('authenticated','public.affiliate_simulation_receipts','SELECT') OR has_table_privilege('anon','public.affiliate_simulation_receipts','SELECT')
  OR has_function_privilege('authenticated','public.affiliate_receipts(uuid,text,jsonb)','EXECUTE') OR has_function_privilege('anon','public.affiliate_receipts(uuid,text,jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'Browser roles can bypass Edge'; END IF;
 RAISE NOTICE 'receipt access, isolation, pending lifecycle and audit passed';
END $$;
ROLLBACK;
