BEGIN;
CREATE FUNCTION public.affiliate_remaining_command(
  p_actor_id uuid, p_request_id uuid, p_action text, p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  target uuid;
  code text;
  payload jsonb;
  fingerprint text;
  prior jsonb;
  result jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin') THEN
    RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid command' USING ERRCODE='22023';
  END IF;
  CASE p_action
    WHEN 'sync_payments' THEN
      IF private.affiliate_pilot_restricted() THEN RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501'; END IF;
      code:='PAYMENTS_SYNCED';
      payload:='{}';
    WHEN 'pilot_scenario' THEN
      target:=(p_payload->>'partner_id')::uuid;
      code:='PILOT_SCENARIO_CREATED';
      payload:=jsonb_build_object('partner_id',target);
      IF NOT EXISTS (SELECT 1 FROM public.affiliate_partners
        WHERE id=target AND status='active' AND private.affiliate_pilot_user(user_id)) THEN
        RAISE EXCEPTION 'Active pilot partner required' USING ERRCODE='42501';
      END IF;
    WHEN 'pilot_mature' THEN
      target:=(p_payload->>'payment_id')::uuid;
      code:='PILOT_MATURITY_SIMULATED';
      payload:=jsonb_build_object('payment_id',target);
      IF NOT EXISTS (SELECT 1 FROM private.affiliate_pilot_scenarios
        WHERE payment_id=target AND private.affiliate_pilot_payment(target) AND private.affiliate_pilot_partner(partner_id)) THEN
        RAISE EXCEPTION 'Fictional scenario required' USING ERRCODE='42501';
      END IF;
    ELSE
      RAISE EXCEPTION 'Invalid command action' USING ERRCODE='22023';
  END CASE;
  IF p_action<>'sync_payments' AND
    (NOT private.affiliate_pilot_restricted() OR NOT private.affiliate_pilot_user(p_actor_id)) THEN
    RAISE EXCEPTION 'Pilot administrator required' USING ERRCODE='42501';
  END IF;
  fingerprint:=encode(sha256(convert_to(payload::text,'UTF8')),'hex');
  prior:=private.affiliate_command_claim(p_actor_id,p_action,p_request_id,fingerprint);
  IF prior IS NOT NULL THEN RETURN prior; END IF;
  CASE p_action
    WHEN 'pilot_scenario' THEN result:=public.affiliate_pilot_create_scenario(p_actor_id,target,p_request_id);
    WHEN 'pilot_mature' THEN result:=public.affiliate_pilot_mature(p_actor_id,target);
    ELSE
      PERFORM public.affiliate_finance(p_actor_id,'sync_payments','{}');
      result:='{}';
  END CASE;
  INSERT INTO private.affiliate_command_executions
    (actor_id,command,request_id,request_fingerprint,command_code,result_data)
    VALUES(p_actor_id,p_action,p_request_id,fingerprint,code,result);
  RETURN jsonb_build_object('requestId',p_request_id,'category','applied','code',code,'data',result);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_remaining_command(uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_remaining_command(uuid,uuid,text,jsonb) TO service_role;
COMMIT;
