BEGIN;
CREATE FUNCTION public.affiliate_admin_settings_command(
  p_actor_id uuid, p_request_id uuid, p_action text, p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  payload jsonb;
  fingerprint text;
  prior jsonb;
  code text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin') THEN
    RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid command' USING ERRCODE='22023';
  END IF;
  CASE p_action
    WHEN 'admin_upsert' THEN
      code:='PARTNER_SAVED';
      payload:=jsonb_build_object('user_id',(p_payload->>'user_id')::uuid,
        'code',upper(btrim(p_payload->>'code')),'status',p_payload->>'status');
    WHEN 'save_rules' THEN
      code:='RULE_SAVED';
      payload:=jsonb_build_object('partner_id',(p_payload->>'partner_id')::uuid,
        'first_bps',(p_payload->>'first_bps')::integer,'repeat_bps',(p_payload->>'repeat_bps')::integer,
        'mode',p_payload->>'mode','months',(p_payload->>'months')::integer);
    WHEN 'save_settings' THEN
      code:='FEE_DRAFT_SAVED';
      payload:=jsonb_build_object('feePolicy',jsonb_build_object(
        'withdrawal',p_payload->'feePolicy'->>'withdrawal',
        'bank',p_payload->'feePolicy'->>'bank',
        'partner_transfer',p_payload->'feePolicy'->>'partner_transfer'));
      IF EXISTS (SELECT 1 FROM jsonb_each_text(payload->'feePolicy') AS choice
        WHERE choice.value IS NULL OR choice.value NOT IN ('company','partner','unconfirmed')) THEN
        RAISE EXCEPTION 'Invalid fee policy' USING ERRCODE='22023';
      END IF;
    ELSE
      RAISE EXCEPTION 'Invalid settings action' USING ERRCODE='22023';
  END CASE;
  IF private.affiliate_pilot_restricted() THEN
    IF NOT private.affiliate_pilot_user(p_actor_id)
      OR (p_action='admin_upsert' AND NOT private.affiliate_pilot_user((payload->>'user_id')::uuid))
      OR (payload->>'partner_id' IS NOT NULL AND NOT private.affiliate_pilot_partner((payload->>'partner_id')::uuid)) THEN
      RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501';
    END IF;
    PERFORM private.assert_affiliate_pilot_dataset();
  END IF;
  fingerprint:=encode(sha256(convert_to(payload::text,'UTF8')),'hex');
  prior:=private.affiliate_command_claim(p_actor_id,p_action,p_request_id,fingerprint);
  IF prior IS NOT NULL THEN RETURN prior; END IF;
  IF p_action='admin_upsert' THEN
    PERFORM public.affiliate_identity(p_actor_id,p_action,payload);
  ELSE
    PERFORM public.affiliate_finance(p_actor_id,p_action,payload);
  END IF;
  INSERT INTO private.affiliate_command_executions
    (actor_id,command,request_id,request_fingerprint,command_code,result_data)
    VALUES(p_actor_id,p_action,p_request_id,fingerprint,code,'{}');
  RETURN jsonb_build_object('requestId',p_request_id,'category','applied','code',code,'data','{}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_admin_settings_command(uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_admin_settings_command(uuid,uuid,text,jsonb) TO service_role;
COMMIT;
