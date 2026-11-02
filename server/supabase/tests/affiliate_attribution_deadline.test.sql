BEGIN;
DO $$
DECLARE
  v_admin uuid:=gen_random_uuid(); v_owner uuid:=gen_random_uuid();
  v_late uuid:=gen_random_uuid(); v_timely uuid:=gen_random_uuid();
  v_code text:='EXP_'||upper(substr(gen_random_uuid()::text,1,8));
  v_token uuid; v_intent uuid; v_deadline timestamptz; r jsonb;
BEGIN
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
    (v_admin,v_admin||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}'),
    (v_owner,v_owner||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  UPDATE public.profiles SET role='admin' WHERE id=v_admin;
  PERFORM public.affiliate_identity(v_admin,'admin_upsert',jsonb_build_object('user_id',v_owner,'code',v_code,'status','active'));
  r:=public.affiliate_identity(NULL,'validate_candidate',jsonb_build_object('code',v_code));
  v_token:=(r->>'token')::uuid;
  -- Simulate the final seconds of a real 30-day candidate without waiting.
  v_deadline:=clock_timestamp()+interval '10 seconds';
  UPDATE private.affiliate_candidates SET expires_at=v_deadline WHERE token=v_token;
  r:=public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',v_token));
  v_intent:=(r->>'intent_token')::uuid;
  IF v_intent IS NULL OR (SELECT expires_at FROM private.affiliate_signup_intents WHERE token=v_intent) IS DISTINCT FROM v_deadline THEN
    RAISE EXCEPTION 'link intent extended original click deadline';
  END IF;
  -- A forged/service fixture created after the original deadline is rejected
  -- even while the current clock is still within the intent's safety window.
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    VALUES(v_late,v_late||'@example.invalid',v_deadline+interval '1 second',clock_timestamp(),'{}');
  r:=public.affiliate_identity(v_late,'bind_signup',jsonb_build_object('intent_token',v_intent));
  IF r->>'bound' IS DISTINCT FROM 'false' OR EXISTS(SELECT 1 FROM public.affiliate_attributions WHERE user_id=v_late) THEN
    RAISE EXCEPTION 'account registered beyond click deadline was attributed';
  END IF;
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    VALUES(v_timely,v_timely||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  r:=public.affiliate_identity(v_timely,'bind_signup',jsonb_build_object('intent_token',v_intent));
  IF r->>'bound' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'timely registration rejected'; END IF;
  -- An expired candidate cannot prepare a new link intent. An explicitly
  -- entered valid manual code remains a distinct, fresh registration choice.
  UPDATE private.affiliate_candidates SET expires_at=clock_timestamp()-interval '1 second' WHERE token=v_token;
  IF public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',v_token))->>'intent_token' IS NOT NULL THEN
    RAISE EXCEPTION 'expired click prepared intent';
  END IF;
  r:=public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',v_token,'manual_code',v_code));
  IF NOT EXISTS(SELECT 1 FROM private.affiliate_signup_intents
    WHERE token=(r->>'intent_token')::uuid AND source='manual' AND expires_at>clock_timestamp()+interval '29 minutes') THEN
    RAISE EXCEPTION 'manual code incorrectly inherits expired link deadline';
  END IF;
END;
$$;
SELECT 'affiliate attribution deadline assertions passed' AS result;
ROLLBACK;
