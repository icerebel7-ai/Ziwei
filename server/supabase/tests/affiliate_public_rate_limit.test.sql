BEGIN;
DO $$
DECLARE
  v_key text:=md5(gen_random_uuid()::text)||md5(gen_random_uuid()::text);
  v_payload jsonb;
  v_admin uuid:=gen_random_uuid(); v_owner uuid:=gen_random_uuid(); v_customer uuid:=gen_random_uuid();
  v_partner uuid; v_token uuid; v_consumed uuid; v_code text:='RATE_'||upper(substr(gen_random_uuid()::text,1,8));
  i integer;
BEGIN
  v_payload:=jsonb_build_object('code','INVALID_NOT_A_PARTNER','_request_key',v_key);
  FOR i IN 1..120 LOOP
    PERFORM public.affiliate_identity(NULL,'validate_candidate',v_payload);
  END LOOP;
  BEGIN
    PERFORM public.affiliate_identity(NULL,'validate_candidate',v_payload);
    RAISE EXCEPTION '121st anonymous request accepted';
  EXCEPTION WHEN SQLSTATE '53000' THEN NULL; END;
  IF (SELECT request_count FROM private.affiliate_public_rate_limits WHERE key_hash=v_key)<>120 THEN
    RAISE EXCEPTION 'request budget not persisted';
  END IF;
  UPDATE private.affiliate_public_rate_limits SET window_started_at=clock_timestamp()-interval '11 minutes' WHERE key_hash=v_key;
  PERFORM public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('_request_key',v_key));
  IF (SELECT request_count FROM private.affiliate_public_rate_limits WHERE key_hash=v_key)<>1 THEN
    RAISE EXCEPTION 'expired rate window did not reset';
  END IF;
  BEGIN
    PERFORM public.affiliate_identity(NULL,'validate_candidate',jsonb_build_object('_request_key','raw-ip-not-allowed'));
    RAISE EXCEPTION 'raw address accepted as request key';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
    (v_admin,v_admin||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}'),
    (v_owner,v_owner||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}'),
    (v_customer,v_customer||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  UPDATE public.profiles SET role='admin' WHERE id=v_admin;
  v_partner:=(public.affiliate_identity(v_admin,'admin_upsert',jsonb_build_object('user_id',v_owner,'code',v_code,'status','active'))#>>'{partner,id}')::uuid;
  INSERT INTO private.affiliate_candidates(partner_id,code_snapshot,expires_at)
    VALUES(v_partner,v_code,clock_timestamp()-interval '1 day') RETURNING token INTO v_token;
  INSERT INTO private.affiliate_signup_intents(partner_id,code_snapshot,source,expires_at,consumed_by,consumed_at)
    VALUES(v_partner,v_code,'manual',clock_timestamp()-interval '1 day',v_customer,clock_timestamp()) RETURNING token INTO v_consumed;
  INSERT INTO private.affiliate_signup_intents(partner_id,code_snapshot,source,expires_at)
    VALUES(v_partner,v_code,'manual',clock_timestamp()-interval '1 day');
  PERFORM public.affiliate_identity(NULL,'validate_candidate',v_payload);
  IF EXISTS(SELECT 1 FROM private.affiliate_candidates WHERE token=v_token) THEN RAISE EXCEPTION 'expired candidate not cleaned'; END IF;
  IF NOT EXISTS(SELECT 1 FROM private.affiliate_signup_intents WHERE token=v_consumed AND consumed_by=v_customer) THEN
    RAISE EXCEPTION 'consumed registration evidence deleted';
  END IF;
  IF EXISTS(SELECT 1 FROM private.affiliate_signup_intents WHERE partner_id=v_partner AND consumed_by IS NULL AND expires_at<clock_timestamp()) THEN
    RAISE EXCEPTION 'expired unused intent not cleaned';
  END IF;
  IF has_table_privilege('authenticated','private.affiliate_public_rate_limits','SELECT') OR
    has_function_privilege('service_role','private.affiliate_identity_core(uuid,text,jsonb)','EXECUTE') OR
    has_function_privilege('authenticated','public.affiliate_identity(uuid,text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'rate limit bypass or client data exposure';
  END IF;
END;
$$;
SELECT 'affiliate public rate-limit assertions passed' AS result;
ROLLBACK;
