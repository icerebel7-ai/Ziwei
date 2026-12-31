BEGIN;
ALTER TABLE private.affiliate_rehearsal_runs
 DROP CONSTRAINT affiliate_rehearsal_runs_status_check,
 ADD CHECK(status IN ('order','mature','draft','approved','unknown','paid','closed')),
 ADD lookup text,
 DROP CONSTRAINT affiliate_rehearsal_runs_reversal_minor_check,
 DROP CONSTRAINT affiliate_rehearsal_runs_batch_minor_check,
 DROP CONSTRAINT affiliate_rehearsal_offset_link,
 ADD gross_minor integer NOT NULL DEFAULT 10000 CHECK (gross_minor>0),
 ADD net_minor integer NOT NULL DEFAULT 9000 CHECK (net_minor BETWEEN 0 AND gross_minor),
 ADD commission_minor integer NOT NULL DEFAULT 3600 CHECK (commission_minor BETWEEN 0 AND net_minor),
 ADD registered_at timestamptz, ADD paid_at timestamptz, ADD mature_at timestamptz,
 ADD revision int NOT NULL DEFAULT 0, ADD account_version int NOT NULL DEFAULT 1,
 ADD loss text, ADD rate_bps integer NOT NULL DEFAULT 4000,
 ADD CHECK (reversal_minor BETWEEN 0 AND commission_minor),
 ADD CHECK (batch_minor>0),
 ADD CHECK ((previous_run_id IS NULL AND offset_minor=0) OR
   (previous_run_id IS NOT NULL AND previous_run_id<>id AND offset_minor>0));

CREATE OR REPLACE FUNCTION private.affiliate_rehearsal_view(r private.affiliate_rehearsal_runs) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT to_jsonb(r)-'workspace_id'
    || jsonb_build_object(
      'clock_at',CASE WHEN r.status='order' THEN r.paid_at ELSE r.mature_at END,
      'currency','USD',
      'can_append',r.status IN ('paid','mature')
        AND coalesce(r.batch_minor,0)+r.offset_minor+r.reversal_minor>r.commission_minor
        AND NOT EXISTS (SELECT 1 FROM private.affiliate_rehearsal_runs child WHERE child.previous_run_id=r.id),
      'receipt',CASE WHEN r.status='paid' THEN jsonb_build_object(
        'reference',r.attempt_id,'amount_minor',r.batch_minor,'currency','USD') END);
$$;

CREATE OR REPLACE FUNCTION public.affiliate_rehearsal_command(
  p_actor_id uuid,p_action text,p_request_id uuid,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  gross int;
  fee int;
  delay_seconds int;
  registered timestamptz;
  paid timestamptz;
  policy private.affiliate_policies;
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
    ('create','mature','draft','approve','pay','pay_unknown','reconcile','processing','mismatch','not_debited','refund','chargeback','change_account','append_order')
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
  -- Preserve old keys for unparameterized commands.
  IF p_payload - ARRAY['mode','id'] <> '{}' THEN
    fingerprint := encode(sha256(convert_to(jsonb_build_array(scope,p_payload)::text,'UTF8')),'hex');
  END IF;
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

  IF p_payload ? 'revision' AND p_payload->>'revision' IS DISTINCT FROM run.revision::text THEN
    RAISE invalid_parameter_value;
  END IF;
  CASE p_action
    WHEN 'create','append_order' THEN
      IF p_action='append_order' AND NOT (private.affiliate_rehearsal_view(run)->>'can_append')::boolean THEN
        RAISE EXCEPTION 'No carry' USING ERRCODE='22023';
      END IF;
      BEGIN
        IF jsonb_strip_nulls(p_payload)<>p_payload THEN RAISE data_exception; END IF;
        gross := coalesce((p_payload->>'gross')::int,10000);
        fee := coalesce((p_payload->>'fee')::int,1000);
        delay_seconds := coalesce((p_payload->>'delay')::int,0);
        registered := coalesce((p_payload->>'registered')::date AT TIME ZONE 'UTC',now());
        IF gross<=0 OR fee NOT BETWEEN 0 AND gross OR delay_seconds<0 OR NOT isfinite(registered)
          OR (p_payload ? 'registered' AND p_payload->>'registered' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') THEN
          RAISE data_exception;
        END IF;
        paid := registered + make_interval(secs=>delay_seconds);
      EXCEPTION WHEN data_exception THEN
        RAISE EXCEPTION 'Invalid synthetic order' USING ERRCODE='22023';
      END;
      -- Read only the approved global terms at synthetic channel success.
      policy := private.current_affiliate_policy(NULL,paid);
      INSERT INTO private.affiliate_rehearsal_runs(workspace_id,creator_id,mode,partner_id,previous_run_id,offset_minor,
        gross_minor,net_minor,registered_at,paid_at,mature_at,rate_bps,commission_minor)
      VALUES (scope,p_actor_id,coalesce(run.mode,p_payload->>'mode'),coalesce(run.partner_id,gen_random_uuid()),
        target,coalesce(coalesce(run.batch_minor,0)+run.offset_minor+run.reversal_minor-run.commission_minor,0),gross,gross-fee,registered,paid,
        paid+make_interval(hours=>coalesce(policy.freeze_hours,720)),coalesce(policy.rate_bps,4000),
        CASE WHEN paid<registered+make_interval(hours=>coalesce(policy.window_hours,720))
          THEN round((gross-fee)::numeric*coalesce(policy.rate_bps,4000)/10000) ELSE 0 END)
      RETURNING * INTO run;
    WHEN 'mature' THEN
      IF run.status='order' THEN run.status := 'mature';
      ELSE RAISE EXCEPTION 'Order cannot mature' USING ERRCODE='22023'; END IF;
    WHEN 'draft' THEN
      IF run.status<>'mature' THEN RAISE EXCEPTION 'Order must mature first' USING ERRCODE='22023'; END IF;
      IF run.commission_minor-run.reversal_minor-run.offset_minor<=0 THEN
        RAISE EXCEPTION 'No positive balance to batch' USING ERRCODE='22023';
      END IF;
      run.status := 'draft';
      run.maker_id := p_actor_id;
      run.batch_minor := run.commission_minor-run.reversal_minor-run.offset_minor;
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
    WHEN 'reconcile','processing','mismatch','not_debited' THEN
      IF run.status<>'unknown' OR run.attempt_id IS NULL THEN
        RAISE EXCEPTION 'No unknown attempt to reconcile' USING ERRCODE='22023';
      END IF;
      -- Deterministic simulator outcome for the original attempt.
      run.lookup := p_action;
      IF p_action='reconcile' THEN run.status := 'paid';
      ELSIF p_action='not_debited' THEN run.status := 'closed'; END IF;
    WHEN 'refund','chargeback','change_account' THEN
      IF p_action='change_account' THEN
        IF run.status NOT IN ('approved','draft') THEN RAISE invalid_parameter_value; END IF;
        run.account_version := run.account_version+1;
      ELSE
        IF run.status='closed' OR run.commission_minor=0 OR run.loss='chargeback' OR (p_action='refund' AND (run.reversal_minor>0 OR run.loss IS NOT NULL))
          OR EXISTS (SELECT FROM private.affiliate_rehearsal_runs WHERE previous_run_id=target)
          THEN RAISE invalid_parameter_value; END IF;
        run.loss := p_action;
        run.reversal_minor := CASE WHEN p_action='chargeback' THEN run.commission_minor
          ELSE run.commission_minor-round(round(run.net_minor::numeric/2)*run.rate_bps/10000) END;
      END IF;
      IF run.status IN ('draft','approved') THEN
        run.status := 'mature';
        run.maker_id := NULL;
        run.reviewer_id := NULL;
        run.batch_minor := NULL;
      END IF;
  END CASE;

  IF p_action NOT IN ('create','append_order') THEN
    run.revision := run.revision+1;
    UPDATE private.affiliate_rehearsal_runs SET
      lookup=run.lookup,revision=run.revision,account_version=run.account_version,loss=run.loss,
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
