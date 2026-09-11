-- Sharing is service-mediated: no raw result, token listing, or attribution writes from clients.
REVOKE INSERT, UPDATE, DELETE ON public.divinations FROM anon, authenticated;
REVOKE ALL ON public.referrals FROM anon, authenticated;
DROP POLICY IF EXISTS "Service role can insert referrals" ON public.referrals;
REVOKE UPDATE (invite_code, invited_by) ON public.profiles FROM authenticated;
ALTER TABLE public.referrals DROP CONSTRAINT referrals_status_check;
ALTER TABLE public.referrals ADD CONSTRAINT referrals_status_check CHECK (status IN ('pending','completed','revoked'));
ALTER TABLE public.referrals ADD COLUMN completed_at timestamptz;
ALTER TABLE public.referrals ADD COLUMN qualifying_divination_id uuid;
UPDATE public.referrals SET completed_at = created_at WHERE status = 'completed';
CREATE INDEX IF NOT EXISTS referrals_inviter_created_idx ON public.referrals(inviter_id, created_at DESC);
INSERT INTO public.ai_configs(key,value) VALUES ('sharing_v1_started_at',now()::text) ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.complete_referral(p_invitee_id uuid,p_invite_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_inviter uuid; v_referral uuid; v_created timestamptz;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_invitee_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  -- Serialize new attribution edges so a simultaneous pair cannot form an invitation cycle.
  PERFORM pg_catalog.pg_advisory_xact_lock(781024601);
  SELECT created_at INTO v_created FROM auth.users WHERE id=p_invitee_id;
  PERFORM 1 FROM public.profiles WHERE id=p_invitee_id FOR UPDATE;
  IF v_created IS NULL OR v_created < (SELECT value::timestamptz FROM public.ai_configs WHERE key='sharing_v1_started_at')
     OR v_created < now()-interval '24 hours' THEN
    RETURN jsonb_build_object('success',false,'reason','not_new_user');
  END IF;
  IF EXISTS(SELECT 1 FROM public.divinations WHERE user_id=p_invitee_id)
     OR EXISTS(SELECT 1 FROM public.credit_ledger WHERE user_id=p_invitee_id AND kind='consume' AND reference_type='divination') THEN
    RETURN jsonb_build_object('success',false,'reason','already_participated');
  END IF;
  SELECT id INTO v_inviter FROM public.profiles WHERE invite_code=p_invite_code;
  IF v_inviter IS NULL THEN RETURN jsonb_build_object('success',false,'reason','invalid_code'); END IF;
  IF v_inviter=p_invitee_id THEN RETURN jsonb_build_object('success',false,'reason','self_referral'); END IF;
  IF EXISTS (
    WITH RECURSIVE ancestors(id) AS (
      SELECT v_inviter UNION
      SELECT r.inviter_id FROM public.referrals r JOIN ancestors a ON r.invitee_id=a.id
    ) SELECT 1 FROM ancestors WHERE id=p_invitee_id
  ) THEN RETURN jsonb_build_object('success',false,'reason','self_referral'); END IF;
  INSERT INTO public.referrals(inviter_id,invitee_id,invite_code,credits_awarded,status)
    VALUES(v_inviter,p_invitee_id,p_invite_code,0,'pending') ON CONFLICT(invitee_id) DO NOTHING RETURNING id INTO v_referral;
  IF v_referral IS NULL THEN RETURN jsonb_build_object('success',false,'reason','already_invited'); END IF;
  UPDATE public.profiles SET invited_by=v_inviter WHERE id=p_invitee_id;
  RETURN jsonb_build_object('success',true,'status','pending');
END $$;
REVOKE ALL ON FUNCTION public.complete_referral(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_referral(uuid,text) TO service_role;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.bind_signup_referral() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_code text;
BEGIN
  SELECT raw_user_meta_data->>'invite_code' INTO v_code FROM auth.users WHERE id=NEW.id;
  IF v_code IS NOT NULL AND length(v_code) <= 64 THEN PERFORM public.complete_referral(NEW.id,v_code); END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.bind_signup_referral() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER bind_signup_referral AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION private.bind_signup_referral();

CREATE OR REPLACE FUNCTION private.award_completed_referral() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_ref public.referrals%ROWTYPE; v_lot uuid; v_balance integer;
BEGIN
  IF NEW.kind <> 'consume' OR NEW.reference_type IS DISTINCT FROM 'divination' OR NEW.delta <> -10 THEN RETURN NEW; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.divinations WHERE id::text=NEW.reference_id AND user_id=NEW.user_id AND length(interpretation)>0)
     OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=NEW.user_id AND email_confirmed_at IS NOT NULL) THEN RETURN NEW; END IF;
  SELECT * INTO v_ref FROM public.referrals WHERE invitee_id=NEW.user_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  UPDATE public.referrals SET status='completed',credits_awarded=10,completed_at=now(),qualifying_divination_id=NEW.reference_id::uuid WHERE id=v_ref.id;
  INSERT INTO public.credit_lots(user_id,source_kind,original_credits,available_credits,refundable_credits,idempotency_key)
    VALUES(v_ref.inviter_id,'referral_reward',10,10,0,'referral:'||v_ref.id) RETURNING id INTO v_lot;
  UPDATE public.profiles SET credits=credits+10,updated_at=now() WHERE id=v_ref.inviter_id RETURNING credits INTO v_balance;
  INSERT INTO public.credit_ledger(user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
    VALUES(v_ref.inviter_id,v_lot,'grant',10,v_balance,'referral',v_ref.id::text,'referral-grant:'||v_ref.id);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.award_completed_referral() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER award_completed_referral AFTER INSERT ON public.credit_ledger FOR EACH ROW EXECUTE FUNCTION private.award_completed_referral();

CREATE TABLE public.result_shares(
 token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 divination_id uuid NOT NULL REFERENCES public.divinations(id) ON DELETE CASCADE,
 show_question boolean NOT NULL DEFAULT false,
 locale text NOT NULL CHECK(locale IN('zh','en')),
 snapshot jsonb NOT NULL,
 invite_code text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
CREATE INDEX result_shares_owner_idx ON public.result_shares(owner_id,divination_id,created_at DESC);
CREATE INDEX result_shares_divination_idx ON public.result_shares(divination_id);
CREATE UNIQUE INDEX result_shares_one_active_idx ON public.result_shares(divination_id) WHERE revoked_at IS NULL;
ALTER TABLE public.result_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.result_shares FROM anon,authenticated;
GRANT ALL ON public.result_shares TO service_role;

CREATE OR REPLACE FUNCTION public.create_result_share(p_user_id uuid,p_divination_id uuid,p_show_question boolean,p_locale text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_d public.divinations%ROWTYPE; v_s public.result_shares%ROWTYPE; v_code text;
BEGIN
 IF p_locale NOT IN('zh','en') OR p_show_question IS NULL THEN RAISE EXCEPTION 'Invalid share settings'; END IF;
 SELECT * INTO v_d FROM public.divinations WHERE id=p_divination_id AND user_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Result not found' USING ERRCODE='P0002'; END IF;
 IF length(v_d.interpretation)=0 OR (NOT EXISTS(SELECT 1 FROM public.credit_ledger WHERE user_id=p_user_id AND reference_id=p_divination_id::text AND kind='consume' AND reference_type='divination' AND delta=-10)
   AND NOT coalesce(v_d.created_at < (SELECT value::timestamptz FROM public.ai_configs WHERE key='credit_v2_started_at'),false)) THEN
   RAISE EXCEPTION 'Result is not completed' USING ERRCODE='22023';
 END IF;
 SELECT * INTO v_s FROM public.result_shares WHERE divination_id=p_divination_id AND revoked_at IS NULL;
 IF FOUND AND v_s.show_question=p_show_question AND v_s.locale=p_locale THEN
   RETURN jsonb_build_object('token',v_s.token,'snapshot',v_s.snapshot,'invite_code',v_s.invite_code);
 END IF;
 UPDATE public.result_shares SET revoked_at=now() WHERE divination_id=p_divination_id AND revoked_at IS NULL;
 v_code:=public.generate_invite_code(p_user_id);
 INSERT INTO public.result_shares(owner_id,divination_id,show_question,locale,invite_code,snapshot)
 VALUES(p_user_id,p_divination_id,p_show_question,p_locale,v_code,jsonb_build_object(
 'question',CASE WHEN p_show_question THEN v_d.question ELSE NULL END,
 'cards',v_d.cards,'interpretation',v_d.interpretation,'created_at',v_d.created_at,'locale',p_locale)) RETURNING * INTO v_s;
 RETURN jsonb_build_object('token',v_s.token,'snapshot',v_s.snapshot,'invite_code',v_s.invite_code);
END $$;
REVOKE ALL ON FUNCTION public.create_result_share(uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_result_share(uuid,uuid,boolean,text) TO service_role;

CREATE OR REPLACE FUNCTION public.generate_invite_code(p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_code text;
BEGIN
 IF auth.uid() IS NOT NULL AND auth.uid()<>p_user_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT invite_code INTO v_code FROM public.profiles WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
 IF v_code IS NOT NULL THEN RETURN v_code; END IF;
 LOOP
   v_code:=replace(gen_random_uuid()::text,'-','');
   BEGIN
     UPDATE public.profiles SET invite_code=v_code,updated_at=now() WHERE id=p_user_id;
     RETURN v_code;
   EXCEPTION WHEN unique_violation THEN NULL;
   END;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.generate_invite_code(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.generate_invite_code(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.get_referral_stats(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object(
   'invite_code',(SELECT invite_code FROM public.profiles WHERE id=p_user_id),
   'total_referrals',count(*),
   'completed_referrals',count(*) FILTER(WHERE status='completed'),
   'pending_referrals',count(*) FILTER(WHERE status='pending'),
   'total_credits_earned',coalesce(sum(credits_awarded) FILTER(WHERE status='completed'),0),
   'referrals',(SELECT coalesce(jsonb_agg(row_to_json(recent)),'[]'::jsonb) FROM (
      SELECT id,credits_awarded,status,created_at,completed_at FROM public.referrals
      WHERE inviter_id=p_user_id ORDER BY created_at DESC,id LIMIT 100
   ) recent)
 ) FROM public.referrals WHERE inviter_id=p_user_id;
$$;
REVOKE ALL ON FUNCTION public.get_referral_stats(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_referral_stats(uuid) TO service_role;
