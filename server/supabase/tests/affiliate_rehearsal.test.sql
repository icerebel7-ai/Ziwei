BEGIN;
DO $$
DECLARE
  maker uuid := gen_random_uuid();
  reviewer uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  workspace uuid := gen_random_uuid();
  fixture uuid;
  key uuid := gen_random_uuid();
  first_result jsonb;
  result jsonb;
  request jsonb;
  step text;
  source jsonb;
  child jsonb;
  child_request jsonb;
BEGIN
  INSERT INTO auth.users(id,email,created_at,updated_at)
  SELECT id,id||'@example.invalid',now(),now() FROM unnest(ARRAY[maker,reviewer,outsider]) id;
  UPDATE public.profiles SET role='admin' WHERE id IN (maker,reviewer,outsider);
  INSERT INTO private.affiliate_rehearsal_members VALUES (maker,workspace),(reviewer,workspace),(outsider,gen_random_uuid());
  EXECUTE 'SET LOCAL ROLE service_role';
  first_result := public.affiliate_rehearsal_command(maker,'create',key,'{"mode":"dual"}');
  fixture := (first_result#>>'{data,id}')::uuid;
  request := jsonb_build_object('id',fixture);
  IF public.affiliate_rehearsal_command(maker,'create',key,'{"mode":"dual"}')->>'category' IS DISTINCT FROM 'replayed' OR
     public.affiliate_rehearsal_command(maker,'create',key,'{"mode":"solo"}')->>'code' IS DISTINCT FROM 'REQUEST_CONFLICT' THEN
    RAISE EXCEPTION 'create replay or conflict failed';
  END IF;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(outsider,'mature',gen_random_uuid(),request);
    RAISE EXCEPTION 'cross-workspace command succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  FOREACH step IN ARRAY ARRAY['mature','draft'] LOOP
    PERFORM public.affiliate_rehearsal_command(maker,step,gen_random_uuid(),request);
  END LOOP;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(maker,'approve',gen_random_uuid(),request);
    RAISE EXCEPTION 'dual mode allowed self-review';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.affiliate_rehearsal_command(reviewer,'approve',gen_random_uuid(),request);
  result := public.affiliate_rehearsal_command(maker,'pay_unknown',key,request);
  IF result#>>'{data,status}' IS DISTINCT FROM 'unknown' OR result#>>'{data,receipt}' IS NOT NULL THEN
    RAISE EXCEPTION 'unknown payment exposed final receipt';
  END IF;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(maker,'pay',gen_random_uuid(),request);
    RAISE EXCEPTION 'unknown payment allowed resending';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  result := public.affiliate_rehearsal_command(reviewer,'reconcile',gen_random_uuid(),request);
  IF result#>>'{data,status}' IS DISTINCT FROM 'paid' OR result#>>'{data,attempt_id}' IS DISTINCT FROM result#>>'{data,receipt,reference}'
     OR result#>>'{data,receipt,amount_minor}' IS DISTINCT FROM '3600' THEN RAISE EXCEPTION 'reconciliation mismatch'; END IF;
  result := public.affiliate_rehearsal_command(maker,'refund',gen_random_uuid(),request);
  IF result#>>'{data,reversal_minor}' IS DISTINCT FROM '1800' OR result#>>'{data,batch_minor}' IS DISTINCT FROM '3600' THEN
    RAISE EXCEPTION 'refund rewrote settled batch';
  END IF;
  source := result->'data';
  IF source->>'can_append' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'missing follow-up action'; END IF;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(outsider,'append_order',key,request);
    RAISE EXCEPTION 'cross-workspace append succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  child := public.affiliate_rehearsal_command(maker,'append_order',key,request)->'data';
  result := public.affiliate_rehearsal_command(maker,'append_order',key,request);
  IF result->>'category' IS DISTINCT FROM 'replayed' OR result->'data' IS DISTINCT FROM child OR
     child->>'previous_run_id' IS DISTINCT FROM fixture::text OR
     child->>'partner_id' IS DISTINCT FROM source->>'partner_id' OR child->>'currency' IS DISTINCT FROM 'USD' OR
     child->>'mode' IS DISTINCT FROM 'dual' OR child->>'order_id'=source->>'order_id' OR
     child->>'offset_minor' IS DISTINCT FROM '1800' OR child->>'commission_minor' IS DISTINCT FROM '3600' THEN
    RAISE EXCEPTION 'invalid follow-up order or replay';
  END IF;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(reviewer,'append_order',gen_random_uuid(),request);
    RAISE EXCEPTION 'refund allocated twice';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  child_request := jsonb_build_object('id',child->>'id');
  PERFORM public.affiliate_rehearsal_command(maker,'mature',gen_random_uuid(),child_request);
  result := public.affiliate_rehearsal_command(maker,'draft',gen_random_uuid(),child_request);
  IF result#>>'{data,batch_minor}' IS DISTINCT FROM '1800' THEN RAISE EXCEPTION 'offset not locked into batch'; END IF;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(maker,'approve',gen_random_uuid(),child_request);
    RAISE EXCEPTION 'follow-up dual mode allowed self-review';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.affiliate_rehearsal_command(reviewer,'approve',gen_random_uuid(),child_request);
  result := public.affiliate_rehearsal_command(maker,'pay',gen_random_uuid(),child_request);
  IF result#>>'{data,receipt,amount_minor}' IS DISTINCT FROM '1800' OR
     result#>>'{data,receipt,reference}' IS NOT DISTINCT FROM source#>>'{receipt,reference}' THEN
    RAISE EXCEPTION 'follow-up receipt mismatch';
  END IF;
  SELECT run INTO result FROM jsonb_array_elements(public.affiliate_rehearsal_command(maker,'list',NULL,'{}')->'data') run
  WHERE run->>'id'=fixture::text;
  IF result->'receipt' IS DISTINCT FROM source->'receipt' OR result->>'can_append' IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'source receipt changed or refund is reusable';
  END IF;
  PERFORM public.affiliate_rehearsal_command(maker,'refund',gen_random_uuid(),child_request);
  result := public.affiliate_rehearsal_command(maker,'append_order',gen_random_uuid(),child_request);
  child_request := jsonb_build_object('id',result#>>'{data,id}');
  PERFORM public.affiliate_rehearsal_command(maker,'refund',gen_random_uuid(),child_request);
  PERFORM public.affiliate_rehearsal_command(maker,'mature',gen_random_uuid(),child_request);
  BEGIN
    PERFORM public.affiliate_rehearsal_command(maker,'draft',gen_random_uuid(),child_request);
    RAISE EXCEPTION 'zero balance allowed a batch';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  fixture := (public.affiliate_rehearsal_command(maker,'create',gen_random_uuid(),'{"mode":"solo"}')#>>'{data,id}')::uuid;
  request := jsonb_build_object('id',fixture);
  FOREACH step IN ARRAY ARRAY['refund','mature','draft','approve','pay'] LOOP
    result := public.affiliate_rehearsal_command(maker,step,gen_random_uuid(),request);
  END LOOP;
  IF result#>>'{data,receipt,amount_minor}' IS DISTINCT FROM '1800' OR result#>>'{data,reviewer_id}' IS DISTINCT FROM maker::text THEN
    RAISE EXCEPTION 'solo self-review or adjusted balance incorrect';
  END IF;
  BEGIN
    PERFORM public.affiliate_rehearsal_command(reviewer,'append_order',gen_random_uuid(),request);
    RAISE EXCEPTION 'already netted pre-payment refund allocated again';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  IF jsonb_array_length(public.affiliate_rehearsal_command(reviewer,'list',NULL,'{}')->'data') IS DISTINCT FROM 4 THEN
    RAISE EXCEPTION 'repeated runs did not retain all batches';
  END IF;
  IF has_function_privilege('authenticated','public.affiliate_rehearsal_command(uuid,text,uuid,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'browser could impersonate an actor through RPC';
  END IF;
END $$;
ROLLBACK;
