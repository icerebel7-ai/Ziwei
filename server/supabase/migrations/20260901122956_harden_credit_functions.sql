-- Close legacy SECURITY DEFINER credit paths and move referral rewards into the ledger.
REVOKE ALL ON FUNCTION public.increment_credits(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_credits(UUID, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.generate_invite_code(p_user_id UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing_code TEXT; new_code TEXT; attempts INTEGER := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN RAISE EXCEPTION 'Cannot generate a code for another user'; END IF;
  SELECT invite_code INTO existing_code FROM public.profiles WHERE id=p_user_id;
  IF existing_code IS NOT NULL THEN RETURN existing_code; END IF;
  LOOP
    new_code := substr(md5(random()::text || clock_timestamp()::text),1,8);
    BEGIN
      UPDATE public.profiles SET invite_code=new_code,updated_at=NOW() WHERE id=p_user_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
      RETURN new_code;
    EXCEPTION WHEN unique_violation THEN
      attempts := attempts+1;
      IF attempts > 10 THEN RAISE EXCEPTION 'Failed to generate unique invite code'; END IF;
    END;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.generate_invite_code(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_invite_code(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.complete_referral(p_invitee_id UUID, p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inviter_id UUID;
  v_referral_id UUID;
  v_lot_id UUID;
  v_balance INTEGER;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_invitee_id THEN
    RAISE EXCEPTION 'Cannot complete a referral for another user';
  END IF;

  SELECT id INTO v_inviter_id FROM public.profiles WHERE invite_code = p_invite_code;
  IF v_inviter_id IS NULL THEN RETURN jsonb_build_object('success', false, 'reason', 'invalid_code'); END IF;
  IF v_inviter_id = p_invitee_id THEN RETURN jsonb_build_object('success', false, 'reason', 'self_referral'); END IF;

  INSERT INTO public.referrals (inviter_id, invitee_id, invite_code, credits_awarded)
  VALUES (v_inviter_id, p_invitee_id, p_invite_code, 10)
  ON CONFLICT (invitee_id) DO NOTHING
  RETURNING id INTO v_referral_id;
  IF v_referral_id IS NULL THEN RETURN jsonb_build_object('success', false, 'reason', 'already_invited'); END IF;

  UPDATE public.profiles SET invited_by = v_inviter_id, updated_at = NOW() WHERE id = p_invitee_id;
  INSERT INTO public.credit_lots (user_id,source_kind,original_credits,available_credits,refundable_credits,idempotency_key)
  VALUES (v_inviter_id,'referral_reward',10,10,0,'referral:' || v_referral_id::text)
  RETURNING id INTO v_lot_id;
  UPDATE public.profiles SET credits=credits+10,updated_at=NOW() WHERE id=v_inviter_id RETURNING credits INTO v_balance;
  INSERT INTO public.credit_ledger (user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
  VALUES (v_inviter_id,v_lot_id,'grant',10,v_balance,'referral',v_referral_id::text,'referral-grant:' || v_referral_id::text);
  RETURN jsonb_build_object('success', true, 'inviter_id', v_inviter_id);
END;
$$;

REVOKE ALL ON FUNCTION public.complete_referral(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_referral(UUID, TEXT) TO authenticated, service_role;

ALTER FUNCTION public.handle_new_user() SET search_path = public;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.get_inviter_name(TEXT) SET search_path = public;
