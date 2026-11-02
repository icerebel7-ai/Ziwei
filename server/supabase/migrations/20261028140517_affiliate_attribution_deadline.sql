-- Do not extend the 30-day click window by exchanging an almost-expired click
-- for a fresh signup intent. The existing consumer checks both account creation
-- and consumption against expires_at, now bounded by the original click.
-- Earlier unused link intents cannot prove their original candidate deadline;
-- invalidate those safely. Already-fixed attribution is never changed.
UPDATE private.affiliate_signup_intents
SET expires_at=least(expires_at,clock_timestamp())
WHERE source='link' AND consumed_by IS NULL;

CREATE OR REPLACE FUNCTION public.affiliate_identity(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_partner public.affiliate_partners%ROWTYPE;
  v_before jsonb;
  v_code text;
  v_token uuid;
  v_expires timestamptz;
  v_link_deadline timestamptz;
  v_source text := 'link';
BEGIN
  -- This gateway accepts the actor only from the authenticated Edge Function.
  IF p_action='validate_candidate' THEN
    v_code:=upper(btrim(p_payload->>'code'));
    SELECT * INTO v_partner FROM public.affiliate_partners WHERE code=v_code AND status='active';
    IF NOT FOUND THEN RETURN jsonb_build_object('token',NULL,'expires_at',NULL); END IF;
    INSERT INTO private.affiliate_candidates(partner_id,code_snapshot) VALUES(v_partner.id,v_partner.code)
      RETURNING token,expires_at INTO v_token,v_expires;
    RETURN jsonb_build_object('token',v_token,'expires_at',v_expires);
  ELSIF p_action='prepare_signup' THEN
    v_code:=upper(btrim(p_payload->>'manual_code'));
    IF v_code IS NOT NULL AND v_code <> '' THEN
      SELECT * INTO v_partner FROM public.affiliate_partners WHERE code=v_code AND status='active';
      IF FOUND THEN v_source:='manual'; END IF;
    END IF;
    IF v_partner.id IS NULL AND coalesce(p_payload->>'candidate_token','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT p.* INTO v_partner FROM private.affiliate_candidates c JOIN public.affiliate_partners p ON p.id=c.partner_id
      WHERE c.token=(p_payload->>'candidate_token')::uuid AND c.expires_at>clock_timestamp() AND p.status='active';
    END IF;
    IF v_partner.id IS NULL THEN RETURN jsonb_build_object('intent_token',NULL); END IF;
    IF v_source='link' THEN
      SELECT expires_at INTO v_link_deadline FROM private.affiliate_candidates
      WHERE token=(p_payload->>'candidate_token')::uuid;
    END IF;
    INSERT INTO private.affiliate_signup_intents(partner_id,code_snapshot,source,expires_at)
      VALUES(v_partner.id,v_partner.code,v_source,
        least(clock_timestamp()+interval '30 minutes',coalesce(v_link_deadline,'infinity'::timestamptz)))
      RETURNING token INTO v_token;
    RETURN jsonb_build_object('intent_token',v_token);
  END IF;

  IF p_actor_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id) THEN
    RAISE insufficient_privilege USING MESSAGE='Authentication required';
  END IF;
  IF p_action='me' THEN
    SELECT * INTO v_partner FROM public.affiliate_partners WHERE user_id=p_actor_id;
    RETURN jsonb_build_object('partner',CASE WHEN v_partner.id IS NULL THEN NULL ELSE to_jsonb(v_partner) END,'payoutsEnabled',false);
  ELSIF p_action='bind_signup' THEN
    RETURN private.consume_affiliate_intent(p_actor_id,p_payload->>'intent_token');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin') THEN
    RAISE insufficient_privilege USING MESSAGE='Admin required';
  END IF;
  IF p_action='admin_list' THEN
    RETURN jsonb_build_object('partners',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('email',pr.email) ORDER BY p.created_at DESC)
      FROM public.affiliate_partners p JOIN public.profiles pr ON pr.id=p.user_id),'[]'::jsonb));
  ELSIF p_action='admin_upsert' THEN
    IF coalesce(p_payload->>'user_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE invalid_parameter_value USING MESSAGE='Invalid user ID';
    END IF;
    SELECT to_jsonb(p) INTO v_before FROM public.affiliate_partners p WHERE user_id=(p_payload->>'user_id')::uuid;
    INSERT INTO public.affiliate_partners(user_id,code,status)
    VALUES((p_payload->>'user_id')::uuid,upper(btrim(p_payload->>'code')),p_payload->>'status')
    ON CONFLICT(user_id) DO UPDATE SET code=EXCLUDED.code,status=EXCLUDED.status,updated_at=clock_timestamp()
    RETURNING * INTO v_partner;
    INSERT INTO private.affiliate_identity_audit(actor_id,partner_id,before_data,after_data)
    VALUES(p_actor_id,v_partner.id,v_before,to_jsonb(v_partner));
    RETURN jsonb_build_object('partner',to_jsonb(v_partner));
  END IF;
  RAISE invalid_parameter_value USING MESSAGE='Unknown affiliate action';
END;
$$;
REVOKE ALL ON FUNCTION public.affiliate_identity(uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_identity(uuid,text,jsonb) TO service_role;
