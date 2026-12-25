BEGIN;
CREATE FUNCTION public.affiliate_review_command(
  p_actor_id uuid, p_request_id uuid, p_action text, p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  target uuid;
  payload jsonb;
  fingerprint text;
  prior jsonb;
  code text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin') THEN
    RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
    OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Invalid simulated command' USING ERRCODE='22023';
  END IF;
  payload:=jsonb_build_object('evidence',btrim(p_payload->>'evidence'),'simulation',true);
  CASE p_action
    WHEN 'review_event' THEN
      target:=(p_payload->>'event_id')::uuid;
      code:='EVENT_REVIEWED';
      payload:=payload||jsonb_build_object('event_id',target,
        'cumulative_refunded_gross_minor',(p_payload->>'cumulative_refunded_gross_minor')::bigint);
    WHEN 'release_hold' THEN
      target:=(p_payload->>'payment_id')::uuid;
      code:='HOLD_RELEASED';
      payload:=payload||jsonb_build_object('payment_id',target);
    ELSE
      RAISE EXCEPTION 'Invalid review action' USING ERRCODE='22023';
  END CASE;
  IF target IS NULL THEN RAISE EXCEPTION 'Review target required' USING ERRCODE='22023'; END IF;
  IF private.affiliate_pilot_restricted() THEN
    IF NOT private.affiliate_pilot_user(p_actor_id)
      OR (p_action='release_hold' AND NOT private.affiliate_pilot_payment(target))
      OR (p_action='review_event' AND NOT EXISTS (
        SELECT 1 FROM public.affiliate_provider_events e
        JOIN public.payment_logs p ON p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment
        WHERE e.id=target AND private.affiliate_pilot_payment(p.id)
      )) THEN
      RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501';
    END IF;
    PERFORM private.assert_affiliate_pilot_dataset();
  END IF;
  fingerprint:=encode(sha256(convert_to(payload::text,'UTF8')),'hex');
  prior:=private.affiliate_command_claim(p_actor_id,p_action,p_request_id,fingerprint);
  IF prior IS NOT NULL THEN RETURN prior; END IF;
  PERFORM public.affiliate_finance(p_actor_id,p_action,payload);
  INSERT INTO private.affiliate_command_executions
    (actor_id,command,request_id,request_fingerprint,command_code,result_data)
    VALUES(p_actor_id,p_action,p_request_id,fingerprint,code,'{}');
  RETURN jsonb_build_object('requestId',p_request_id,'category','applied','code',code);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_review_command(uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_review_command(uuid,uuid,text,jsonb) TO service_role;
COMMIT;
