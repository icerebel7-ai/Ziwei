BEGIN;

-- A separate private workspace. Its fictional parties never become users,
-- affiliate partners, payment logs, formal ledger entries or Storage objects.
CREATE TABLE private.affiliate_rehearsal_members (
  actor_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL
);
CREATE TABLE private.affiliate_rehearsal_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  creator_id uuid NOT NULL,
  mode text NOT NULL CHECK (mode IN ('solo','dual')),
  status text NOT NULL DEFAULT 'order' CHECK (status IN ('order','mature','draft','approved','unknown','paid')),
  partner_id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL DEFAULT gen_random_uuid(),
  reversal_minor integer NOT NULL DEFAULT 0 CHECK (reversal_minor IN (0,1800)),
  batch_minor integer CHECK (batch_minor IN (1800,3600)),
  maker_id uuid,
  reviewer_id uuid,
  attempt_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.affiliate_rehearsal_receipts (
  actor_id uuid NOT NULL,
  action text NOT NULL,
  request_id uuid NOT NULL,
  request_fingerprint text NOT NULL,
  result_data jsonb NOT NULL,
  PRIMARY KEY (actor_id,action,request_id)
);
ALTER TABLE private.affiliate_rehearsal_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_rehearsal_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON private.affiliate_rehearsal_receipts TO service_role;

CREATE INDEX affiliate_rehearsal_runs_workspace_idx ON private.affiliate_rehearsal_runs(workspace_id,created_at DESC,id);
ALTER TABLE private.affiliate_rehearsal_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_rehearsal_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_rehearsal_members,private.affiliate_rehearsal_runs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.affiliate_rehearsal_members TO service_role;
GRANT SELECT,INSERT,UPDATE ON private.affiliate_rehearsal_runs TO service_role;

CREATE FUNCTION private.affiliate_rehearsal_view(r private.affiliate_rehearsal_runs) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT to_jsonb(r)-'workspace_id'
    || jsonb_build_object('gross_minor',10000,'net_minor',9000,'commission_minor',3600,
      'receipt',CASE WHEN r.status='paid' THEN jsonb_build_object(
        'reference',r.attempt_id,'amount_minor',r.batch_minor,'currency','USD') END);
$$;

CREATE FUNCTION public.affiliate_rehearsal_command(
  p_actor_id uuid,p_action text,p_request_id uuid,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  scope uuid;
  run private.affiliate_rehearsal_runs%ROWTYPE;
  target uuid;
  fingerprint text;
  prior private.affiliate_rehearsal_receipts%ROWTYPE;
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
    ('create','mature','draft','approve','pay','pay_unknown','reconcile','refund')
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

  fingerprint := encode(sha256(convert_to(jsonb_build_array(scope,target,p_payload->>'mode')::text,'UTF8')),'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'affiliate-rehearsal:'||p_actor_id||':'||p_action||':'||p_request_id,0));
  SELECT * INTO prior FROM private.affiliate_rehearsal_receipts
  WHERE actor_id=p_actor_id AND action=p_action AND request_id=p_request_id;
  IF FOUND THEN
    IF prior.request_fingerprint <> fingerprint THEN
      RETURN jsonb_build_object('requestId',p_request_id,'category','conflict','code','REQUEST_CONFLICT');
    END IF;
    RETURN jsonb_build_object('requestId',p_request_id,'category','replayed','code','REHEARSAL_SAVED','data',prior.result_data);
  END IF;

  CASE p_action
    WHEN 'create' THEN
      INSERT INTO private.affiliate_rehearsal_runs(workspace_id,creator_id,mode)
      VALUES (scope,p_actor_id,p_payload->>'mode') RETURNING * INTO run;
    WHEN 'mature' THEN
      IF run.status='order' THEN run.status := 'mature';
      ELSE RAISE EXCEPTION 'Order cannot mature' USING ERRCODE='22023'; END IF;
    WHEN 'draft' THEN
      IF run.status<>'mature' THEN RAISE EXCEPTION 'Order must mature first' USING ERRCODE='22023'; END IF;
      run.status := 'draft';
      run.maker_id := p_actor_id;
      run.batch_minor := 3600-run.reversal_minor;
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

  IF p_action<>'create' THEN
    UPDATE private.affiliate_rehearsal_runs SET
      status=run.status,maker_id=run.maker_id,reviewer_id=run.reviewer_id,
      reversal_minor=run.reversal_minor,batch_minor=run.batch_minor,attempt_id=run.attempt_id
    WHERE id=run.id;
  END IF;
  result := private.affiliate_rehearsal_view(run);
  INSERT INTO private.affiliate_rehearsal_receipts(actor_id,action,request_id,request_fingerprint,result_data)
  VALUES (p_actor_id,p_action,p_request_id,fingerprint,result);
  RETURN jsonb_build_object('requestId',p_request_id,'category','applied','code','REHEARSAL_SAVED','data',result);
END $$;

REVOKE ALL ON FUNCTION private.affiliate_rehearsal_view(private.affiliate_rehearsal_runs),
  public.affiliate_rehearsal_command(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_rehearsal_view(private.affiliate_rehearsal_runs),
  public.affiliate_rehearsal_command(uuid,text,uuid,jsonb) TO service_role;
COMMIT;
