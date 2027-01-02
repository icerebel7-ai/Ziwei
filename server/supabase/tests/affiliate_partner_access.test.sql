-- Isolated synthetic accounts only.
BEGIN;
DO $$
DECLARE
  a uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  payload jsonb:=jsonb_build_object('user_id',owner_id,'code','QA_LONG6','status','active');
  partner jsonb;
BEGIN
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    SELECT u,u||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}' FROM unnest(array[a,owner_id,outsider]) u;
  UPDATE public.profiles SET role='admin' WHERE id=a;
  UPDATE private.affiliate_pilot_settings SET restricted=true;
  INSERT INTO private.affiliate_pilot_members(user_id) VALUES(a),(owner_id);
  PERFORM public.affiliate_admin_settings_command(a,gen_random_uuid(),'admin_upsert',payload);
  BEGIN
    PERFORM public.affiliate_identity(outsider,'me');
    RAISE EXCEPTION 'outside pilot';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE private.affiliate_pilot_settings SET restricted=false;
  IF public.affiliate_identity(NULL,'validate_candidate',payload)->>'token' IS NOT NULL THEN
    RAISE EXCEPTION 'pilot link became public';
  END IF;
  IF public.affiliate_identity(NULL,'prepare_signup','{"manual_code":"QA_LONG6"}')->>'intent_token' IS NOT NULL THEN
    RAISE EXCEPTION 'pilot code became public';
  END IF;
  partner:=public.affiliate_identity(owner_id,'me')->'partner';
  IF partner->>'can_share' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'pilot share enabled'; END IF;
END $$;
ROLLBACK;

BEGIN;
DO $$
DECLARE
  a uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); buyer uuid;
  payload jsonb:=jsonb_build_object('user_id',owner_id,'code','QA_LONG6','status','active');
  partner_id text; token text; intent text; state text; preview jsonb;
BEGIN
  UPDATE private.affiliate_pilot_settings SET restricted=false;
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    SELECT u,u||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}' FROM unnest(array[a,owner_id]) u;
  UPDATE public.profiles SET role='admin' WHERE id=a;
  PERFORM public.affiliate_admin_settings_command(a,gen_random_uuid(),'admin_upsert',payload);
  partner_id:=public.affiliate_identity(owner_id,'me')#>>'{partner,id}';
  SELECT p INTO preview FROM jsonb_array_elements(public.affiliate_identity(a,'admin_list')->'partners') p
    WHERE p->>'id'=partner_id;
  IF preview->>'can_share' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'preview unavailable'; END IF;

  -- Age the issued code, never reuse a click token for a later visit.
  UPDATE public.affiliate_partners SET created_at=now()-interval '65 days' WHERE user_id=owner_id;
  FOR i IN 1..2 LOOP
    token:=public.affiliate_identity(NULL,'validate_candidate',payload)->>'token';
    intent:=public.affiliate_identity(NULL,'prepare_signup',jsonb_build_object('candidate_token',token))->>'intent_token';
    buyer:=gen_random_uuid();
    INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
      VALUES(buyer,buyer||'@example.invalid',clock_timestamp(),clock_timestamp(),'{}');
    IF public.affiliate_identity(buyer,'bind_signup',jsonb_build_object('intent_token',intent))->>'bound'
      IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'long-lived link failed'; END IF;
    IF i=1 THEN
      -- Advance the synthetic history by 32 days between visits.
      UPDATE auth.users SET created_at=created_at-interval '32 days' WHERE id=buyer;
    END IF;
  END LOOP;
  FOREACH state IN ARRAY ARRAY['suspended','active','terminated'] LOOP
    PERFORM public.affiliate_admin_settings_command(a,gen_random_uuid(),'admin_upsert',payload||jsonb_build_object('status',state));
    preview:=public.affiliate_identity(owner_id,'me')->'partner';
    IF preview->>'id' IS DISTINCT FROM partner_id OR preview->>'status' IS DISTINCT FROM state
      OR (preview->>'can_share')::boolean IS DISTINCT FROM (state='active')
      OR (public.affiliate_identity(NULL,'validate_candidate',payload)->>'token' IS NOT NULL)<>(state='active')
      THEN RAISE EXCEPTION 'incorrect access after %',state; END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.affiliate_attributions WHERE affiliate_attributions.partner_id::text=preview->>'id')<>2
    THEN RAISE EXCEPTION 'lost history'; END IF;
END $$;
ROLLBACK;
