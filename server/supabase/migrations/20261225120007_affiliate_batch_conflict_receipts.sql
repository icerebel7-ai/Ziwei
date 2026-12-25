BEGIN;
CREATE OR REPLACE FUNCTION public.affiliate_batch_command(
  p_actor_id uuid, p_request_id uuid, p_action text, p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  target uuid;
  payload jsonb;
  fingerprint text;
  prior jsonb;
  code text;
  outcome text := 'applied';
  result_data jsonb := '{}'::jsonb;
  batch public.affiliate_batches%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin') THEN
    RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
    OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Invalid simulated command' USING ERRCODE='22023';
  END IF;
  CASE p_action
    WHEN 'create_batch' THEN
      target:=(p_payload->>'partner_id')::uuid;
      code:='BATCH_CREATED';
      payload:=jsonb_build_object('partner_id',target,'currency',upper(btrim(p_payload->>'currency')),
        'min_amount',(p_payload->>'min_amount')::bigint,'simulation',true);
    WHEN 'batch_status' THEN
      target:=(p_payload->>'batch_id')::uuid;
      code:='BATCH_STATUS_SAVED';
      IF p_payload->>'expected_status' IS NULL OR p_payload->>'expected_amount_minor' IS NULL THEN
        RAISE EXCEPTION 'Reviewed batch state required' USING ERRCODE='22023';
      END IF;
      payload:=jsonb_build_object('batch_id',target,'status',p_payload->>'status',
        'receipt_reference',btrim(p_payload->>'receipt_reference'),'simulation',true,
        'expected_status',p_payload->>'expected_status',
        'expected_amount_minor',(p_payload->>'expected_amount_minor')::bigint);
    ELSE
      RAISE EXCEPTION 'Invalid batch action' USING ERRCODE='22023';
  END CASE;
  IF target IS NULL THEN RAISE EXCEPTION 'Batch target required' USING ERRCODE='22023'; END IF;
  IF private.affiliate_pilot_restricted() THEN
    IF NOT private.affiliate_pilot_user(p_actor_id)
      OR (p_action='create_batch' AND NOT private.affiliate_pilot_partner(target))
      OR (p_action='batch_status' AND NOT private.affiliate_pilot_batch(target)) THEN
      RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501';
    END IF;
    PERFORM private.assert_affiliate_pilot_dataset();
  END IF;
  fingerprint:=encode(sha256(convert_to(payload::text,'UTF8')),'hex');
  prior:=private.affiliate_command_claim(p_actor_id,p_action,p_request_id,fingerprint);
  IF prior IS NOT NULL THEN
    IF prior->>'code' IN ('VERSION_CHANGED', 'BATCH_TRANSITION_REJECTED') THEN
      RETURN jsonb_set(prior, '{category}', '"conflict"');
    END IF;
    RETURN prior;
  END IF;
  IF p_action='batch_status' THEN
    SELECT * INTO batch FROM public.affiliate_batches WHERE id=target FOR UPDATE;
    IF NOT FOUND OR batch.simulation IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Simulated batch required' USING ERRCODE='22023';
    END IF;
    IF batch.status IS DISTINCT FROM payload->>'expected_status'
      OR batch.amount_minor IS DISTINCT FROM (payload->>'expected_amount_minor')::bigint THEN
      outcome := 'conflict';
      code := 'VERSION_CHANGED';
      result_data := jsonb_build_object('status',batch.status,'amountMinor',batch.amount_minor::text);
    END IF;
  END IF;
  IF outcome = 'applied' THEN
    BEGIN
      PERFORM public.affiliate_finance(p_actor_id,p_action,payload-'expected_status'-'expected_amount_minor');
    EXCEPTION WHEN raise_exception THEN
      IF p_action<>'batch_status' OR SQLERRM<>'Invalid batch transition' THEN RAISE; END IF;
      outcome := 'conflict';
      code := 'BATCH_TRANSITION_REJECTED';
      result_data := jsonb_build_object('status',batch.status,'amountMinor',batch.amount_minor::text);
    END;
  END IF;
  INSERT INTO private.affiliate_command_executions
    (actor_id,command,request_id,request_fingerprint,command_code,result_data)
    VALUES(p_actor_id,p_action,p_request_id,fingerprint,code,result_data);
  RETURN jsonb_build_object('requestId',p_request_id,'category',outcome,'code',code,'data',result_data);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_batch_command(uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_batch_command(uuid,uuid,text,jsonb) TO service_role;
COMMIT;
