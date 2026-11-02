-- Independent partner identity. Browser roles never receive mutation or customer attribution access.
CREATE TABLE public.affiliate_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE CHECK (code = upper(code) AND code ~ '^[A-Z0-9_-]{4,64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','terminated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.affiliate_attributions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  code_snapshot text NOT NULL,
  source text NOT NULL CHECK (source IN ('link','manual')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_attributions_partner_idx ON public.affiliate_attributions(partner_id);
ALTER TABLE public.affiliate_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_attributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.affiliate_partners, public.affiliate_attributions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.affiliate_partners TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.affiliate_partners, public.affiliate_attributions TO service_role;
CREATE POLICY affiliate_partner_read_own ON public.affiliate_partners
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE TABLE private.affiliate_candidates (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  code_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX affiliate_candidates_partner_idx ON private.affiliate_candidates(partner_id);
CREATE TABLE private.affiliate_signup_intents (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  code_snapshot text NOT NULL,
  source text NOT NULL CHECK (source IN ('link','manual')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '30 minutes',
  consumed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  consumed_at timestamptz
);
CREATE INDEX affiliate_signup_intents_partner_idx ON private.affiliate_signup_intents(partner_id);
CREATE INDEX affiliate_signup_intents_consumer_idx ON private.affiliate_signup_intents(consumed_by);
CREATE TABLE private.affiliate_identity_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  before_data jsonb,
  after_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_identity_audit_actor_idx ON private.affiliate_identity_audit(actor_id);
CREATE INDEX affiliate_identity_audit_partner_idx ON private.affiliate_identity_audit(partner_id);
ALTER TABLE private.affiliate_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_signup_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_identity_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_candidates, private.affiliate_signup_intents, private.affiliate_identity_audit FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.reject_affiliate_attribution_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Affiliate attribution is immutable';
END;
$$;
REVOKE ALL ON FUNCTION private.reject_affiliate_attribution_mutation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER affiliate_attribution_immutable BEFORE UPDATE OR DELETE ON public.affiliate_attributions
  FOR EACH ROW EXECUTE FUNCTION private.reject_affiliate_attribution_mutation();

CREATE FUNCTION private.consume_affiliate_intent(p_user_id uuid, p_token text)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_intent private.affiliate_signup_intents%ROWTYPE;
  v_partner public.affiliate_partners%ROWTYPE;
  v_created_at timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_token IS NULL OR p_token !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN jsonb_build_object('bound',false,'reason','invalid_intent');
  END IF;
  PERFORM 1 FROM public.profiles WHERE id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('bound',false,'reason','profile_missing'); END IF;
  IF EXISTS (SELECT 1 FROM public.affiliate_attributions WHERE user_id=p_user_id) THEN
    RETURN jsonb_build_object('bound',true,'reason','already_bound');
  END IF;
  SELECT * INTO v_intent FROM private.affiliate_signup_intents WHERE token=p_token::uuid FOR UPDATE;
  IF NOT FOUND OR v_intent.expires_at <= clock_timestamp() OR v_intent.consumed_by IS NOT NULL THEN
    RETURN jsonb_build_object('bound',false,'reason','invalid_intent');
  END IF;
  SELECT created_at INTO v_created_at FROM auth.users WHERE id=p_user_id;
  IF v_created_at IS NULL OR v_created_at < v_intent.created_at OR v_created_at > v_intent.expires_at THEN
    RETURN jsonb_build_object('bound',false,'reason','existing_user');
  END IF;
  SELECT * INTO v_partner FROM public.affiliate_partners WHERE id=v_intent.partner_id FOR SHARE;
  IF v_partner.status <> 'active' OR v_partner.user_id=p_user_id THEN
    RETURN jsonb_build_object('bound',false,'reason','partner_unavailable');
  END IF;
  INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source)
  VALUES(p_user_id,v_intent.partner_id,v_intent.code_snapshot,v_intent.source);
  UPDATE private.affiliate_signup_intents SET consumed_by=p_user_id,consumed_at=clock_timestamp() WHERE token=v_intent.token;
  RETURN jsonb_build_object('bound',true,'reason','bound');
END;
$$;
REVOKE ALL ON FUNCTION private.consume_affiliate_intent(uuid,text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.affiliate_identity(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_partner public.affiliate_partners%ROWTYPE;
  v_before jsonb;
  v_code text;
  v_token uuid;
  v_expires timestamptz;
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
    INSERT INTO private.affiliate_signup_intents(partner_id,code_snapshot,source)
      VALUES(v_partner.id,v_partner.code,v_source) RETURNING token INTO v_token;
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

CREATE FUNCTION private.bind_signup_affiliate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_token text;
BEGIN
  SELECT raw_user_meta_data->>'affiliate_intent' INTO v_token FROM auth.users WHERE id=NEW.id;
  IF v_token IS NOT NULL THEN PERFORM private.consume_affiliate_intent(NEW.id,v_token); END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Attribution failure must not prevent ordinary account registration.
  RAISE LOG 'Affiliate signup attribution deferred';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.bind_signup_affiliate() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER bind_signup_affiliate AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.bind_signup_affiliate();

-- Profiles are created by the existing trusted auth trigger, never by a client choosing role or balance.
REVOKE INSERT ON public.profiles FROM anon, authenticated;
REVOKE UPDATE ON public.profiles FROM anon, authenticated;
REVOKE UPDATE(role,credits,invite_code,invited_by) ON public.profiles FROM anon, authenticated;
GRANT UPDATE(full_name,language,daily_fortune_claimed_at,updated_at) ON public.profiles TO authenticated;
