BEGIN;

-- Only the controlled adapter uses these reservations. No payment provider or
-- affiliate ledger entry is created by this command.
CREATE UNIQUE INDEX affiliate_simulated_pending_target
  ON private.affiliate_command_executions ((result_data->>'targetId'))
  WHERE command='simulate_external_receipt' AND command_code='AWAITING_RECEIPT';

CREATE FUNCTION public.affiliate_reserve_simulated_receipt(
  p_actor_id uuid, p_request_id uuid, p_target_id uuid, p_amount_minor integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_fingerprint text;
  v_prior jsonb;
  v_data jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin')
    OR (private.affiliate_pilot_restricted() AND NOT private.affiliate_pilot_user(p_actor_id)) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR p_target_id IS NULL OR coalesce(p_amount_minor,0)<=0 THEN
    RAISE EXCEPTION 'Invalid simulated reservation' USING ERRCODE='22023';
  END IF;
  v_data:=jsonb_build_object('targetId',p_target_id,'reservedMinor',p_amount_minor);
  v_fingerprint:=encode(sha256(convert_to(v_data::text,'UTF8')),'hex');
  v_prior:=private.affiliate_command_claim(p_actor_id,'simulate_external_receipt',p_request_id,v_fingerprint);
  IF v_prior IS NOT NULL THEN
    IF v_prior->>'code'='AWAITING_RECEIPT' THEN
      RETURN v_prior||jsonb_build_object('category','unknown');
    END IF;
    RETURN v_prior;
  END IF;

  INSERT INTO private.affiliate_command_executions(
    actor_id,command,request_id,request_fingerprint,command_code,result_data
  ) VALUES (
    p_actor_id,'simulate_external_receipt',p_request_id,v_fingerprint,'AWAITING_RECEIPT',v_data
  ) ON CONFLICT ((result_data->>'targetId'))
    WHERE command='simulate_external_receipt' AND command_code='AWAITING_RECEIPT'
    DO NOTHING;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('requestId',p_request_id,'category','conflict','code','TARGET_RESERVED');
  END IF;
  -- The caller may invoke its fake adapter only after this transaction commits
  -- and only when this response grants the one-time dispatch.
  RETURN jsonb_build_object('requestId',p_request_id,'category','unknown',
    'code','AWAITING_RECEIPT','data',v_data,'dispatch',true);
END $$;

REVOKE ALL ON FUNCTION public.affiliate_reserve_simulated_receipt(uuid,uuid,uuid,integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_reserve_simulated_receipt(uuid,uuid,uuid,integer)
  TO service_role;

COMMIT;
