BEGIN;
DO $$
DECLARE
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  customer uuid:=gen_random_uuid(); registered timestamptz;
  click text; preview jsonb; result jsonb;
BEGIN
  INSERT INTO auth.users(id,email,created_at,raw_user_meta_data) VALUES(a,a||'@example.invalid',now(),'{}'),(b,b||'@example.invalid',now(),'{}');
  INSERT INTO profiles(id,email) VALUES(a,a||'@example.invalid'),(b,b||'@example.invalid') ON CONFLICT DO NOTHING;
  INSERT INTO affiliate_partners(user_id,code,status) VALUES(a,'LINK77','active'),(b,'HAND77','active');
  click:=affiliate_identity(NULL,'validate_candidate','{"code":"LINK77"}')->>'token';
  preview:=affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',click,'manual_code','hand77'));
  IF NOT preview @> '{"code":"HAND77","source":"manual"}' OR preview->>'intent_token' IS NULL THEN
    RAISE EXCEPTION 'Missing manual source confirmation';
  END IF;
  -- Simulate a newly provisioned owner to exercise the self-purchase guard independently of account age.
  UPDATE auth.users SET created_at=clock_timestamp() WHERE id=b;
  result:=affiliate_identity(b,'bind_signup',preview);
  IF result->>'reason' IS DISTINCT FROM 'partner_unavailable' THEN RAISE EXCEPTION 'self attribution'; END IF;
  UPDATE affiliate_partners SET status='suspended' WHERE user_id=b;
  registered:=clock_timestamp();
  INSERT INTO auth.users(id,email,created_at,raw_user_meta_data) VALUES(customer,customer||'@example.invalid',registered,'{}');
  INSERT INTO profiles(id,email) VALUES(customer,customer||'@example.invalid') ON CONFLICT DO NOTHING;
  result:=affiliate_bind_signup_command(customer,gen_random_uuid(),jsonb_build_object('intent_token',preview->>'intent_token'))->'data';
  IF result->>'reason' IS DISTINCT FROM 'partner_unavailable' THEN RAISE EXCEPTION 'paused after preview'; END IF;
  preview:=affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',click,'manual_code','HAND77'));
  IF NOT preview @> '{"code":"LINK77","source":"link"}' THEN RAISE EXCEPTION 'wrong fallback'; END IF;
  result:=affiliate_bind_signup_command(customer,gen_random_uuid(),jsonb_build_object('intent_token',preview->>'intent_token'))->'data';
  IF result->>'reason' IS DISTINCT FROM 'existing_user' THEN RAISE EXCEPTION 'late click bound existing account'; END IF;

  customer:=gen_random_uuid();
  registered:=clock_timestamp();
  INSERT INTO auth.users(id,email,created_at,raw_user_meta_data)
    VALUES(customer,customer||'@example.invalid',registered,jsonb_build_object('affiliate_intent',preview->>'intent_token'));
  INSERT INTO profiles(id,email) VALUES(customer,customer||'@example.invalid') ON CONFLICT DO NOTHING;
  UPDATE affiliate_partners SET status='active' WHERE user_id=b;
  preview:=affiliate_identity(NULL,'prepare_signup','{"manual_code":"HAND77"}');
  result:=affiliate_bind_signup_command(customer,gen_random_uuid(),jsonb_build_object('intent_token',preview->>'intent_token'))->'data';
  IF result->>'reason' IS DISTINCT FROM 'already_bound' OR NOT EXISTS (
    SELECT FROM affiliate_attributions t JOIN auth.users u ON u.id=t.user_id
    WHERE u.id=customer AND u.created_at=registered AND t.code_snapshot='LINK77'
  ) THEN RAISE EXCEPTION 'email registration changed on another login'; END IF;
  IF affiliate_identity(NULL,'prepare_signup','{"manual_code":"INVALID77"}')->>'intent_token' IS NOT NULL THEN
    RAISE EXCEPTION 'invalid manual accepted';
  END IF;
  customer:=gen_random_uuid();
  preview:=affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',click,'manual_code','INVALID77'));
  IF NOT preview @> '{"code":"LINK77","source":"link"}' THEN RAISE EXCEPTION 'invalid manual displaced link'; END IF;
  INSERT INTO auth.users(id,email,created_at,raw_user_meta_data) VALUES(customer,customer||'@example.invalid',clock_timestamp(),'{}');
  INSERT INTO profiles(id,email) VALUES(customer,customer||'@example.invalid') ON CONFLICT DO NOTHING;
  result:=affiliate_bind_signup_command(customer,gen_random_uuid(),jsonb_build_object('intent_token',preview->>'intent_token'))->'data';
  IF result->>'reason' IS DISTINCT FROM 'bound' THEN RAISE EXCEPTION 'OAuth callback did not bind'; END IF;
  UPDATE private.affiliate_pilot_settings SET restricted=true;
  BEGIN
    PERFORM affiliate_identity(NULL,'prepare_signup','{"manual_code":"HAND77"}');
    RAISE EXCEPTION 'pilot source publicly available';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
