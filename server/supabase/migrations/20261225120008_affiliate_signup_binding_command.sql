BEGIN;
CREATE FUNCTION public.affiliate_bind_signup_command(
  p_actor_id uuid, p_request_id uuid, p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  intent_id uuid := (p_payload->>'intent_token')::uuid;
  fingerprint text;
  previous jsonb;
  result jsonb;
BEGIN
  IF private.affiliate_pilot_restricted() THEN
    RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501';
  END IF;
  IF intent_id IS NULL THEN
    RAISE EXCEPTION 'Signup intent required' USING ERRCODE='22023';
  END IF;
  fingerprint := encode(sha256(convert_to(intent_id::text,'UTF8')),'hex');
  previous := private.affiliate_command_claim(p_actor_id,'bind_signup',p_request_id,fingerprint);
  IF previous IS NOT NULL THEN RETURN previous; END IF;
  result := public.affiliate_identity(p_actor_id,'bind_signup',jsonb_build_object('intent_token',intent_id));
  INSERT INTO private.affiliate_command_executions
    (actor_id,command,request_id,request_fingerprint,command_code,result_data)
    VALUES (p_actor_id,'bind_signup',p_request_id,fingerprint,'SIGNUP_BINDING_CHECKED',result);
  RETURN jsonb_build_object('requestId',p_request_id,'category','applied','code','SIGNUP_BINDING_CHECKED','data',result);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_bind_signup_command(uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_bind_signup_command(uuid,uuid,jsonb) TO service_role;
COMMIT;
