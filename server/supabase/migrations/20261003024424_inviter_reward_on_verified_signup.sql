-- Existing signup grants remain in the ledger; no new signup grant is permitted.
REVOKE EXECUTE ON FUNCTION public.claim_signup_trial() FROM authenticated, service_role;
DROP TRIGGER IF EXISTS award_completed_referral ON public.credit_ledger;

CREATE OR REPLACE FUNCTION private.award_verified_referral(p_invitee_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_ref public.referrals%ROWTYPE; v_lot uuid; v_balance integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_invitee_id AND email_confirmed_at IS NOT NULL) THEN RETURN; END IF;
  SELECT * INTO v_ref FROM public.referrals WHERE invitee_id = p_invitee_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO public.credit_lots(user_id, source_kind, original_credits, available_credits, refundable_credits, idempotency_key)
    VALUES(v_ref.inviter_id, 'referral_reward', 10, 10, 0, 'referral:' || v_ref.id)
    RETURNING id INTO v_lot;
  UPDATE public.profiles SET credits = credits + 10, updated_at = now()
    WHERE id = v_ref.inviter_id RETURNING credits INTO v_balance;
  INSERT INTO public.credit_ledger(user_id, lot_id, kind, delta, balance_after, reference_type, reference_id, idempotency_key)
    VALUES(v_ref.inviter_id, v_lot, 'grant', 10, v_balance, 'referral', v_ref.id::text, 'referral-grant:' || v_ref.id);
  UPDATE public.referrals SET status = 'completed', credits_awarded = 10, completed_at = now()
    WHERE id = v_ref.id;
END $$;
REVOKE ALL ON FUNCTION private.award_verified_referral(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.award_referral_on_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.award_verified_referral(NEW.invitee_id);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.award_referral_on_insert() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER award_referral_on_insert AFTER INSERT ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION private.award_referral_on_insert();

CREATE OR REPLACE FUNCTION private.award_referral_on_confirmation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    PERFORM private.award_verified_referral(NEW.id);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.award_referral_on_confirmation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER award_referral_on_confirmation AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.award_referral_on_confirmation();

-- Complete existing pending invitations whose invitees already verified.
DO $$
DECLARE v_invitee_id uuid;
BEGIN
  FOR v_invitee_id IN
    SELECT r.invitee_id FROM public.referrals r
    JOIN auth.users u ON u.id = r.invitee_id
    WHERE r.status = 'pending' AND u.email_confirmed_at IS NOT NULL
  LOOP
    PERFORM private.award_verified_referral(v_invitee_id);
  END LOOP;
END $$;
