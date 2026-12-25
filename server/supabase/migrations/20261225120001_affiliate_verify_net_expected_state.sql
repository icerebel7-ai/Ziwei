BEGIN;
ALTER TABLE public.affiliate_commissions
  ADD COLUMN IF NOT EXISTS review_version uuid NOT NULL DEFAULT gen_random_uuid();

CREATE OR REPLACE FUNCTION private.affiliate_bump_review_version()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    NEW.review_version := gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.affiliate_bump_review_version() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER affiliate_bump_review_version
  BEFORE UPDATE ON public.affiliate_commissions
  FOR EACH ROW EXECUTE FUNCTION private.affiliate_bump_review_version();

CREATE OR REPLACE FUNCTION public.affiliate_verify_net_command(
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
  IF p_payload ? 'expected_state' THEN
    IF coalesce(p_payload->>'expected_state','') NOT IN ('pending_net','verified','held') THEN
      RAISE EXCEPTION 'Invalid expected commission state' USING ERRCODE='22023';
    END IF;
    v_payload:=v_payload||jsonb_build_object('expected_state',p_payload->>'expected_state');
  END IF;
  IF p_payload ? 'expected_version' THEN
    IF coalesce(p_payload->>'expected_version','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Invalid expected commission version' USING ERRCODE='22023';
    END IF;
    v_payload:=v_payload||jsonb_build_object('expected_version',(p_payload->>'expected_version')::uuid);
  END IF;
  v_fingerprint:=pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(v_payload::text,'UTF8')),
    'hex'
  );
  v_prior:=private.affiliate_command_claim(p_actor_id,'verify_net',p_request_id,v_fingerprint);
  IF v_prior IS NOT NULL THEN RETURN v_prior; END IF;

  SELECT c.* INTO v_commission FROM public.affiliate_commissions c
    WHERE c.payment_id=(v_payload->>'payment_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('payment_id','PAYMENT_NOT_FOUND'));
  END IF;
  IF v_commission.environment IS DISTINCT FROM 'test_mode' THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','invalid','code','INVALID_INPUT',
      'fieldErrors',jsonb_build_object('payment_id','NOT_TEST_ORDER'));
  END IF;
  IF (v_payload ? 'expected_version' AND (v_payload->>'expected_version')::uuid IS DISTINCT FROM v_commission.review_version)
    OR (v_payload ? 'expected_state'
    AND (v_payload->>'expected_state' IS DISTINCT FROM v_commission.state::text
      OR v_commission.net_minor IS NOT NULL)) THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','conflict','code','VERSION_CHANGED',
      'data',jsonb_build_object('state',v_commission.state));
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
COMMIT;
