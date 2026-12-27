BEGIN;

-- A single successor reserves the source refund without modifying its historical receipt.
ALTER TABLE private.affiliate_rehearsal_runs
  ADD COLUMN previous_run_id uuid UNIQUE REFERENCES private.affiliate_rehearsal_runs(id),
  ADD COLUMN offset_minor integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT affiliate_rehearsal_offset_link CHECK (
    (previous_run_id IS NULL AND offset_minor=0)
    OR (previous_run_id IS NOT NULL AND previous_run_id<>id AND offset_minor=1800)
  );

CREATE OR REPLACE FUNCTION private.affiliate_rehearsal_view(r private.affiliate_rehearsal_runs) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT to_jsonb(r)-'workspace_id'
    || jsonb_build_object('gross_minor',10000,'net_minor',9000,'commission_minor',3600,
      'currency','USD',
      'can_append',r.status='paid' AND r.reversal_minor=1800
        AND r.batch_minor=3600-r.offset_minor
        AND NOT EXISTS (SELECT 1 FROM private.affiliate_rehearsal_runs child WHERE child.previous_run_id=r.id),
      'receipt',CASE WHEN r.status='paid' THEN jsonb_build_object(
        'reference',r.attempt_id,'amount_minor',r.batch_minor,'currency','USD') END);
$$;

CREATE OR REPLACE FUNCTION public.affiliate_rehearsal_command(
  p_actor_id uuid,p_action text,p_request_id uuid,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  scope uuid;
  run private.affiliate_rehearsal_runs%ROWTYPE;
  target uuid;
  fingerprint text;
  command_name text;
  shared_receipts boolean := to_regclass('private.affiliate_rehearsal_receipts') IS NULL;
  prior jsonb;
  prior_fingerprint text;
  result jsonb;
BEGIN
  SELECT m.workspace_id INTO scope FROM private.affiliate_rehearsal_members m
  JOIN public.profiles p ON p.id=m.actor_id WHERE m.actor_id=p_actor_id AND p.role='admin';
  IF NOT FOUND THEN RAISE EXCEPTION 'Rehearsal access denied' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(private.affiliate_rehearsal_view(r) ORDER BY r.created_at DESC,r.id),'[]')
    INTO result FROM private.affiliate_rehearsal_runs r WHERE r.workspace_id=scope;
    RETURN jsonb_build_object('data',result);
  END IF;
  IF p_request_id IS NULL OR p_action IS NULL OR p_action NOT IN
    ('create','mature','draft','approve','pay','pay_unknown','reconcile','refund','append_order')
    OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid rehearsal command' USING ERRCODE='22023';
  END IF;

  IF p_action='create' THEN
    IF coalesce(p_payload->>'mode','') NOT IN ('solo','dual') THEN
      RAISE EXCEPTION 'Invalid rehearsal mode' USING ERRCODE='22023';
    END IF;
  ELSE
    target := (p_payload->>'id')::uuid;
    SELECT * INTO run FROM private.affiliate_rehearsal_runs WHERE id=target AND workspace_id=scope FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Rehearsal access denied' USING ERRCODE='42501'; END IF;
  END IF;

  command_name := 'rehearsal_'||p_action;
  fingerprint := encode(sha256(convert_to(jsonb_build_array(scope,target,p_payload->>'mode')::text,'UTF8')),'hex');
  IF shared_receipts THEN
    -- Early Staging deployments store rehearsal replays in the shared command table.
    prior := private.affiliate_command_claim(p_actor_id,command_name,p_request_id,fingerprint);
    IF prior IS NOT NULL THEN RETURN prior; END IF;
  ELSE
    PERFORM pg_advisory_xact_lock(hashtextextended(
      'affiliate-rehearsal:'||p_actor_id||':'||p_action||':'||p_request_id,0));
    SELECT request_fingerprint,result_data INTO prior_fingerprint,prior
    FROM private.affiliate_rehearsal_receipts
    WHERE actor_id=p_actor_id AND action=p_action AND request_id=p_request_id;
    IF FOUND THEN
      IF prior_fingerprint<>fingerprint THEN
        RETURN jsonb_build_object('requestId',p_request_id,'category','conflict','code','REQUEST_CONFLICT');
      END IF;
      RETURN jsonb_build_object('requestId',p_request_id,'category','replayed','code','REHEARSAL_SAVED','data',prior);
    END IF;
  END IF;

  CASE p_action
    WHEN 'create' THEN
      INSERT INTO private.affiliate_rehearsal_runs(workspace_id,creator_id,mode)
      VALUES (scope,p_actor_id,p_payload->>'mode') RETURNING * INTO run;
    WHEN 'append_order' THEN
      -- The source lock serializes attempts; the unique link also prevents a second allocation.
      IF run.status<>'paid' OR run.reversal_minor<>1800 OR run.batch_minor IS DISTINCT FROM 3600-run.offset_minor
        OR EXISTS (SELECT 1 FROM private.affiliate_rehearsal_runs WHERE previous_run_id=target) THEN
        RAISE EXCEPTION 'No unallocated paid refund to carry forward' USING ERRCODE='22023';
      END IF;
      INSERT INTO private.affiliate_rehearsal_runs(workspace_id,creator_id,mode,partner_id,previous_run_id,offset_minor)
      VALUES (scope,p_actor_id,run.mode,run.partner_id,target,run.reversal_minor) RETURNING * INTO run;
    WHEN 'mature' THEN
      IF run.status='order' THEN run.status := 'mature';
      ELSE RAISE EXCEPTION 'Order cannot mature' USING ERRCODE='22023'; END IF;
    WHEN 'draft' THEN
      IF run.status<>'mature' THEN RAISE EXCEPTION 'Order must mature first' USING ERRCODE='22023'; END IF;
      IF 3600-run.reversal_minor-run.offset_minor<=0 THEN
        RAISE EXCEPTION 'No positive balance to batch' USING ERRCODE='22023';
      END IF;
      run.status := 'draft';
      run.maker_id := p_actor_id;
      run.batch_minor := 3600-run.reversal_minor-run.offset_minor;
    WHEN 'approve' THEN
      IF run.status<>'draft' THEN RAISE EXCEPTION 'Batch needs a draft' USING ERRCODE='22023'; END IF;
      IF run.mode='dual' AND run.maker_id=p_actor_id THEN
        RAISE EXCEPTION 'Independent reviewer required' USING ERRCODE='42501', DETAIL='INDEPENDENT_REVIEW_REQUIRED';
      END IF;
      run.status := 'approved';
      run.reviewer_id := p_actor_id;
    WHEN 'pay','pay_unknown' THEN
      IF run.status<>'approved' OR run.attempt_id IS NOT NULL THEN
        RAISE EXCEPTION 'Batch cannot send again' USING ERRCODE='22023';
      END IF;
      run.attempt_id := gen_random_uuid();
      run.status := CASE p_action WHEN 'pay' THEN 'paid' ELSE 'unknown' END;
    WHEN 'reconcile' THEN
      IF run.status<>'unknown' OR run.attempt_id IS NULL THEN
        RAISE EXCEPTION 'No unknown attempt to reconcile' USING ERRCODE='22023';
      END IF;
      -- Deterministic simulator outcome for the original attempt.
      run.status := 'paid';
    WHEN 'refund' THEN
      IF run.status NOT IN ('order','mature','paid') OR run.reversal_minor<>0 THEN
        RAISE EXCEPTION 'Refund unavailable in this state' USING ERRCODE='22023';
      END IF;
      run.reversal_minor := 1800;
  END CASE;

  IF p_action NOT IN ('create','append_order') THEN
    UPDATE private.affiliate_rehearsal_runs SET
      status=run.status,maker_id=run.maker_id,reviewer_id=run.reviewer_id,
      reversal_minor=run.reversal_minor,batch_minor=run.batch_minor,attempt_id=run.attempt_id
    WHERE id=run.id;
  END IF;
  result := private.affiliate_rehearsal_view(run);
  IF shared_receipts THEN
    INSERT INTO private.affiliate_command_executions(actor_id,command,request_id,request_fingerprint,command_code,result_data)
    VALUES (p_actor_id,command_name,p_request_id,fingerprint,'REHEARSAL_SAVED',result);
  ELSE
    INSERT INTO private.affiliate_rehearsal_receipts(actor_id,action,request_id,request_fingerprint,result_data)
    VALUES (p_actor_id,p_action,p_request_id,fingerprint,result);
  END IF;
  RETURN jsonb_build_object('requestId',p_request_id,'category','applied','code','REHEARSAL_SAVED','data',result);
END $$;

COMMIT;
