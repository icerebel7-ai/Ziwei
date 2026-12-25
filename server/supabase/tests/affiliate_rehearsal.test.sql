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
BEGIN
  IF to_regclass('private.affiliate_command_executions') IS NOT NULL OR
     to_regprocedure('private.affiliate_command_claim(uuid,text,uuid,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Rehearsal-only acceptance must run against the legacy baseline';
  END IF;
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
  fixture := (public.affiliate_rehearsal_command(maker,'create',gen_random_uuid(),'{"mode":"solo"}')#>>'{data,id}')::uuid;
  request := jsonb_build_object('id',fixture);
  FOREACH step IN ARRAY ARRAY['refund','mature','draft','approve','pay'] LOOP
    result := public.affiliate_rehearsal_command(maker,step,gen_random_uuid(),request);
  END LOOP;
  IF result#>>'{data,receipt,amount_minor}' IS DISTINCT FROM '1800' OR result#>>'{data,reviewer_id}' IS DISTINCT FROM maker::text THEN
    RAISE EXCEPTION 'solo self-review or adjusted balance incorrect';
  END IF;
  IF jsonb_array_length(public.affiliate_rehearsal_command(reviewer,'list',NULL,'{}')->'data') IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'repeated runs did not retain both batches';
  END IF;
  IF has_function_privilege('authenticated','public.affiliate_rehearsal_command(uuid,text,uuid,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'browser could impersonate an actor through RPC';
  END IF;
END $$;
ROLLBACK;
