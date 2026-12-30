-- Show the exact public code selected for this intent without disclosing account IDs.
DO $migration$
DECLARE
  body text:=pg_get_functiondef('private.affiliate_identity_core(uuid,text,jsonb)'::regprocedure);
  anchor text:='RETURN jsonb_build_object(''intent_token'',v_token);';
BEGIN
  IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing signup response'; END IF;
  EXECUTE replace(body,anchor,
    'RETURN jsonb_build_object(''intent_token'',v_token,''source'',v_source,''code'',v_partner.code);');
END $migration$;
