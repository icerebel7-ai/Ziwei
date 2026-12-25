-- One actor-scoped command receipt for net verification. Business validation,
-- locks, ledger and audit remain inside the existing affiliate_finance function.
CREATE TABLE private.affiliate_command_executions (
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  command text NOT NULL CHECK (command ~ '^[a-z][a-z0-9_]{0,63}$'),
  request_id uuid NOT NULL,
  request_fingerprint text NOT NULL CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'),
  command_code text NOT NULL CHECK (command_code ~ '^[A-Z][A-Z0-9_]{0,63}$'),
  result_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, command, request_id)
);
ALTER TABLE private.affiliate_command_executions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_command_executions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON private.affiliate_command_executions TO service_role;

-- Normalize only the request shape needed to compute a stable fingerprint.
-- Business rules (matching the commission gross, immutable post-verification
-- amounts, valid partner state and so on) remain with affiliate_finance.
CREATE FUNCTION private.affiliate_verify_net_payload(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE
  v_gross bigint;
  v_tax bigint;
  v_payment_fee bigint;
  v_fx_fee bigint;
  v_currency text;
  v_evidence text;
BEGIN
  IF p_payload IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid net verification payload' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(p_payload->'payment_id') IS DISTINCT FROM 'string'
    OR coalesce(p_payload->>'payment_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'Invalid net verification payment' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(p_payload->'currency') IS DISTINCT FROM 'string'
    OR coalesce(p_payload->>'currency','') !~ '^[A-Za-z]{3}$' THEN
    RAISE EXCEPTION 'Invalid net verification currency' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(p_payload->'evidence') IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION 'Invalid net verification evidence' USING ERRCODE='22023';
  END IF;
  v_currency:=upper(p_payload->>'currency');
  v_evidence:=btrim(p_payload->>'evidence');
  IF v_evidence IS NULL OR length(v_evidence)<3 THEN
    RAISE EXCEPTION 'Invalid net verification evidence' USING ERRCODE='22023';
  END IF;
  IF p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Only explicit test simulation net verification is enabled' USING ERRCODE='22023';
  END IF;
  IF p_payload->'gross_minor' IS NULL OR jsonb_typeof(p_payload->'gross_minor') NOT IN ('number','string')
    OR coalesce(p_payload->>'gross_minor','') !~ '^[0-9]{1,16}$' THEN
    RAISE EXCEPTION 'Invalid net verification gross amount' USING ERRCODE='22023';
  END IF;
  IF p_payload->'tax_minor' IS NULL OR jsonb_typeof(p_payload->'tax_minor') NOT IN ('number','string')
    OR coalesce(p_payload->>'tax_minor','') !~ '^[0-9]{1,16}$' THEN
    RAISE EXCEPTION 'Invalid net verification tax amount' USING ERRCODE='22023';
  END IF;
  IF p_payload->'payment_fee_minor' IS NULL OR jsonb_typeof(p_payload->'payment_fee_minor') NOT IN ('number','string')
    OR coalesce(p_payload->>'payment_fee_minor','') !~ '^[0-9]{1,16}$' THEN
    RAISE EXCEPTION 'Invalid net verification payment fee' USING ERRCODE='22023';
  END IF;
  IF p_payload->'fx_fee_minor' IS NULL OR jsonb_typeof(p_payload->'fx_fee_minor') NOT IN ('number','string')
    OR coalesce(p_payload->>'fx_fee_minor','') !~ '^[0-9]{1,16}$' THEN
    RAISE EXCEPTION 'Invalid net verification FX fee' USING ERRCODE='22023';
  END IF;
  v_gross:=(p_payload->>'gross_minor')::bigint;
  v_tax:=(p_payload->>'tax_minor')::bigint;
  v_payment_fee:=(p_payload->>'payment_fee_minor')::bigint;
  v_fx_fee:=(p_payload->>'fx_fee_minor')::bigint;
  IF greatest(v_gross,v_tax,v_payment_fee,v_fx_fee)>9007199254740991 THEN
    RAISE EXCEPTION 'Invalid net verification amount range' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object(
    'payment_id',lower(p_payload->>'payment_id'),
    'currency',v_currency,
    'gross_minor',v_gross,
    'tax_minor',v_tax,
    'payment_fee_minor',v_payment_fee,
    'fx_fee_minor',v_fx_fee,
    'evidence',v_evidence,
    'simulation',true
  );
END $$;
REVOKE ALL ON FUNCTION private.affiliate_verify_net_payload(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_verify_net_payload(jsonb) TO service_role;

-- Claim the command identity for the whole transaction. A conflicting reuse of
-- a request id returns no stored data; a matching replay returns only the
-- previously committed result. The caller must run this before its mutation.
CREATE FUNCTION private.affiliate_command_claim(
  p_actor_id uuid,
  p_command text,
  p_request_id uuid,
  p_fingerprint text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  existing private.affiliate_command_executions%ROWTYPE;
BEGIN
  IF p_actor_id IS NULL OR p_command IS NULL OR p_request_id IS NULL OR p_fingerprint IS NULL THEN
    RAISE EXCEPTION 'Command identity required' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'affiliate-command:'||p_actor_id::text||':'||p_command||':'||p_request_id::text,0
  ));
  SELECT * INTO existing
    FROM private.affiliate_command_executions e
    WHERE e.actor_id=p_actor_id AND e.command=p_command AND e.request_id=p_request_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF existing.request_fingerprint IS DISTINCT FROM p_fingerprint THEN
    RETURN jsonb_build_object(
      'requestId',p_request_id,
      'category','conflict',
      'code','REQUEST_CONFLICT'
    );
  END IF;
  RETURN jsonb_build_object(
    'requestId',p_request_id,
    'category','replayed',
    'code',existing.command_code,
    'data',existing.result_data
  );
END $$;
REVOKE ALL ON FUNCTION private.affiliate_command_claim(uuid,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_command_claim(uuid,text,uuid,text) TO service_role;

CREATE FUNCTION public.affiliate_verify_net_command(
  p_actor_id uuid,
  p_request_id uuid,
  p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_payload jsonb;
  v_fingerprint text;
  v_prior jsonb;
  v_result jsonb;
  v_commission public.affiliate_commissions%ROWTYPE;
  v_gross bigint;
  v_tax bigint;
  v_payment_fee bigint;
  v_fx_fee bigint;
BEGIN
  IF p_actor_id IS NULL OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'Actor and request ID required' USING ERRCODE='22023';
  END IF;
  -- Replay must not become an authorization bypass after role or pilot loss.
  IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor_id AND p.role='admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;
  v_payload:=private.affiliate_verify_net_payload(p_payload);
  IF private.affiliate_pilot_restricted() THEN
    IF NOT private.affiliate_pilot_user(p_actor_id) THEN
      RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501';
    END IF;
    IF NOT private.affiliate_pilot_payment((v_payload->>'payment_id')::uuid) THEN
      RAISE EXCEPTION 'Pilot target denied' USING ERRCODE='42501';
    END IF;
    PERFORM private.assert_affiliate_pilot_dataset();
  END IF;
  v_fingerprint:=pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(v_payload::text,'UTF8')),
    'hex'
  );
  v_prior:=private.affiliate_command_claim(p_actor_id,'verify_net',p_request_id,v_fingerprint);
  IF v_prior IS NOT NULL THEN RETURN v_prior; END IF;

  SELECT c.* INTO v_commission FROM public.affiliate_commissions c
    WHERE c.payment_id=(v_payload->>'payment_id')::uuid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('payment_id','PAYMENT_NOT_FOUND'));
  END IF;
  IF v_commission.environment IS DISTINCT FROM 'test_mode' THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('payment_id','NOT_TEST_ORDER'));
  END IF;
  IF v_commission.currency IS DISTINCT FROM 'USD' THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('currency','UNSUPPORTED_CURRENCY'));
  END IF;
  IF (v_payload->>'currency') IS DISTINCT FROM v_commission.currency THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('currency','CURRENCY_MISMATCH'));
  END IF;
  v_gross:=(v_payload->>'gross_minor')::bigint;
  v_tax:=(v_payload->>'tax_minor')::bigint;
  v_payment_fee:=(v_payload->>'payment_fee_minor')::bigint;
  v_fx_fee:=(v_payload->>'fx_fee_minor')::bigint;
  IF v_gross IS DISTINCT FROM v_commission.gross_minor THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('gross_minor','GROSS_MISMATCH'));
  END IF;
  IF v_tax+v_payment_fee+v_fx_fee>v_gross THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object(
        'tax_minor','FEES_EXCEED_GROSS',
        'payment_fee_minor','FEES_EXCEED_GROSS',
        'fx_fee_minor','FEES_EXCEED_GROSS'
      ));
  END IF;

  v_result:=public.affiliate_finance(p_actor_id,'verify_net',v_payload);
  INSERT INTO private.affiliate_command_executions(
    actor_id,command,request_id,request_fingerprint,command_code,result_data
  ) VALUES(
    p_actor_id,'verify_net',p_request_id,v_fingerprint,'NET_VERIFIED',v_result
  );
  RETURN jsonb_build_object(
    'requestId',p_request_id,
    'category','applied',
    'code','NET_VERIFIED',
    'data',v_result
  );
END $$;
REVOKE ALL ON FUNCTION public.affiliate_verify_net_command(uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_verify_net_command(uuid,uuid,jsonb) TO service_role;
