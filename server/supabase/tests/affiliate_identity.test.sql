-- Run only on the isolated Staging project. All fixtures roll back.
BEGIN;
DO $$
DECLARE
  v_admin uuid:=gen_random_uuid(); v_a uuid:=gen_random_uuid(); v_b uuid:=gen_random_uuid();
  v_old uuid:=gen_random_uuid(); v_email uuid:=gen_random_uuid(); v_oauth uuid:=gen_random_uuid();
  v_other uuid:=gen_random_uuid(); v_customer uuid:=gen_random_uuid(); v_expired uuid:=gen_random_uuid();
  v_pa uuid; v_pb uuid; v_code_a text:='QA_A_'||substr(gen_random_uuid()::text,1,8);
  v_code_b text:='QA_B_'||substr(gen_random_uuid()::text,1,8); v_token text; v_intent text; r jsonb;
BEGIN
  v_code_a:=upper(v_code_a); v_code_b:=upper(v_code_b);
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
    (v_admin,v_admin||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}'),
    (v_a,v_a||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}'),
    (v_b,v_b||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}'),
    (v_old,v_old||'@example.invalid',clock_timestamp()-interval '1 day',clock_timestamp(),'{}'),
    (v_customer,v_customer||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  UPDATE public.profiles SET role='admin' WHERE id=v_admin;
  r:=public.affiliate_identity(v_admin,'admin_upsert',jsonb_build_object('user_id',v_a,'code',v_code_a,'status','active'));
  v_pa:=(r#>>'{partner,id}')::uuid;
  r:=public.affiliate_identity(v_admin,'admin_upsert',jsonb_build_object('user_id',v_b,'code',v_code_b,'status','active'));
  v_pb:=(r#>>'{partner,id}')::uuid;
  IF v_pa IS NULL OR v_pb IS NULL THEN RAISE EXCEPTION 'partners not created'; END IF;
  IF (public.affiliate_identity(v_a,'me','{}')->>'payoutsEnabled')::boolean THEN RAISE EXCEPTION 'real payouts enabled'; END IF;
  IF public.affiliate_identity(v_customer,'me','{}')->'partner' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'customer has partner'; END IF;
  BEGIN
    PERFORM public.affiliate_identity(v_a,'admin_list','{}');
    RAISE EXCEPTION 'non-admin listed partners';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF jsonb_array_length(public.affiliate_identity(v_admin,'admin_list','{}')->'partners')<2 THEN RAISE EXCEPTION 'admin list incomplete'; END IF;
  IF NOT EXISTS(SELECT 1 FROM private.affiliate_identity_audit WHERE actor_id=v_admin AND partner_id=v_pa) THEN RAISE EXCEPTION 'missing audit'; END IF;

  -- Validation is server-side; invalid/manual input must not replace an earlier valid link.
  r:=public.affiliate_identity(NULL,'validate_candidate',jsonb_build_object('code','INVALID_NOT_A_PARTNER'));
  IF r->>'token' IS NOT NULL THEN RAISE EXCEPTION 'invalid code accepted'; END IF;
  r:=public.affiliate_identity(NULL,'validate_candidate',jsonb_build_object('code',lower(v_code_a)));
  v_token:=r->>'token';
  IF v_token IS NULL OR (r->>'expires_at')::timestamptz < now()+interval '29 days' THEN RAISE EXCEPTION 'candidate window wrong'; END IF;
  r:=public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',v_token,'manual_code','NO_SUCH_PARTNER'));
  v_intent:=r->>'intent_token';
  IF NOT EXISTS(SELECT 1 FROM private.affiliate_signup_intents WHERE token=v_intent::uuid AND partner_id=v_pa AND source='link') THEN
    RAISE EXCEPTION 'invalid manual code replaced link';
  END IF;
  r:=public.affiliate_identity(v_old,'bind_signup',jsonb_build_object('intent_token',v_intent));
  IF r->>'reason' IS DISTINCT FROM 'existing_user' THEN RAISE EXCEPTION 'old customer acquired attribution'; END IF;

  -- Email registration can atomically consume its pre-registration intent, alongside credits referral.
  UPDATE public.profiles SET invite_code='INV_'||substr(v_a::text,1,8) WHERE id=v_a;
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    VALUES(v_email,v_email||'@example.invalid',clock_timestamp(),clock_timestamp(),
      jsonb_build_object('affiliate_intent',v_intent,'invite_code','INV_'||substr(v_a::text,1,8)));
  IF NOT EXISTS(SELECT 1 FROM public.affiliate_attributions WHERE user_id=v_email AND partner_id=v_pa AND source='link') THEN RAISE EXCEPTION 'email bind failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.referrals WHERE invitee_id=v_email AND inviter_id=v_a) THEN RAISE EXCEPTION 'credit referral lost'; END IF;
  r:=public.affiliate_identity(v_email,'bind_signup',jsonb_build_object('intent_token',v_intent));
  IF r->>'reason' IS DISTINCT FROM 'already_bound' THEN RAISE EXCEPTION 'bind replay not idempotent'; END IF;

  -- Valid manual entry wins over a valid link; OAuth callback may bind only a newly-created account.
  r:=public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',v_token,'manual_code',v_code_b));
  v_intent:=r->>'intent_token';
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    VALUES(v_oauth,v_oauth||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  r:=public.affiliate_bind_signup_command(v_oauth,v_intent::uuid,jsonb_build_object('intent_token',upper(v_intent)));
  IF r->>'category' IS DISTINCT FROM 'applied' OR r#>>'{data,bound}' IS DISTINCT FROM 'true'
    OR NOT EXISTS(SELECT 1 FROM public.affiliate_attributions WHERE user_id=v_oauth AND partner_id=v_pb AND source='manual') THEN RAISE EXCEPTION 'manual/OAuth binding failed'; END IF;
  IF public.affiliate_bind_signup_command(v_oauth,v_intent::uuid,jsonb_build_object('intent_token',v_intent))
    IS DISTINCT FROM jsonb_set(r,'{category}','"replayed"') THEN RAISE EXCEPTION 'signup command did not replay original binding'; END IF;
  IF public.affiliate_bind_signup_command(v_oauth,v_intent::uuid,jsonb_build_object('intent_token',gen_random_uuid()))->>'code'
    IS DISTINCT FROM 'REQUEST_CONFLICT' THEN RAISE EXCEPTION 'signup command reused with a different intent'; END IF;
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    VALUES(v_other,v_other||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  r:=public.affiliate_identity(v_other,'bind_signup',jsonb_build_object('intent_token',v_intent));
  IF r->>'bound' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'single-use intent reused by another account'; END IF;
  BEGIN
    UPDATE public.affiliate_attributions SET partner_id=v_pb WHERE user_id=v_email;
    RAISE EXCEPTION 'attribution mutable';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Affiliate attribution is immutable' THEN RAISE; END IF; END;
  BEGIN
    DELETE FROM public.affiliate_attributions WHERE user_id=v_email;
    RAISE EXCEPTION 'attribution deletable';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Affiliate attribution is immutable' THEN RAISE; END IF; END;

  -- Expired candidates/intents and suspended partners cannot establish new attribution.
  UPDATE private.affiliate_candidates SET expires_at=clock_timestamp()-interval '1 second' WHERE token=v_token::uuid;
  IF public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',v_token))->>'intent_token' IS NOT NULL THEN RAISE EXCEPTION 'expired candidate accepted'; END IF;
  r:=public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('manual_code',v_code_a));
  v_intent:=r->>'intent_token';
  UPDATE private.affiliate_signup_intents SET expires_at=clock_timestamp()-interval '1 second' WHERE token=v_intent::uuid;
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    VALUES(v_expired,v_expired||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
  IF public.affiliate_identity(v_expired,'bind_signup',jsonb_build_object('intent_token',v_intent))->>'bound' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'expired intent accepted'; END IF;
  r:=public.affiliate_identity(v_admin,'admin_upsert',jsonb_build_object('user_id',v_b,'code',v_code_b,'status','suspended'));
  IF public.affiliate_identity(NULL,'validate_candidate',jsonb_build_object('code',v_code_b))->>'token' IS NOT NULL THEN RAISE EXCEPTION 'suspended code accepted'; END IF;

  IF has_table_privilege('anon','public.affiliate_partners','SELECT') OR
     has_table_privilege('authenticated','public.affiliate_attributions','SELECT') OR
     has_table_privilege('authenticated','public.affiliate_partners','UPDATE') OR
     has_table_privilege('authenticated','public.profiles','INSERT') OR
     has_column_privilege('authenticated','public.profiles','role','UPDATE') OR
     has_column_privilege('authenticated','public.profiles','credits','UPDATE') OR
     has_function_privilege('authenticated','public.affiliate_identity(uuid,text,jsonb)','EXECUTE') OR
     has_function_privilege('anon','public.affiliate_identity(uuid,text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'browser privilege too broad';
  END IF;
  PERFORM set_config('affiliate_test.partner_a',v_a::text,true);
  PERFORM set_config('affiliate_test.partner_b',v_b::text,true);
  PERFORM set_config('affiliate_test.customer',v_customer::text,true);
END;
$$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('affiliate_test.partner_a'),true);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.affiliate_partners)<>1 OR
    EXISTS(SELECT 1 FROM public.affiliate_partners WHERE user_id<>auth.uid()) THEN RAISE EXCEPTION 'partner A row isolation failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub',current_setting('affiliate_test.partner_b'),true);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.affiliate_partners)<>1 OR
    EXISTS(SELECT 1 FROM public.affiliate_partners WHERE user_id<>auth.uid()) THEN RAISE EXCEPTION 'partner B row isolation failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub',current_setting('affiliate_test.customer'),true);
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM public.affiliate_partners) THEN RAISE EXCEPTION 'ordinary customer reads partners'; END IF;
END $$;
RESET ROLE;
SELECT 'affiliate identity assertions passed' AS result;
ROLLBACK;
