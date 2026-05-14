-- Add invite_code and invited_by columns to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS invite_code TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES auth.users(id);

-- Referrals tracking table
CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL,
  credits_awarded INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'revoked')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_invitee UNIQUE (invitee_id)
);

-- RLS for referrals
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own referrals as inviter"
  ON public.referrals FOR SELECT
  USING (inviter_id = auth.uid());

CREATE POLICY "Service role can insert referrals"
  ON public.referrals FOR INSERT
  WITH CHECK (true);

-- Generate invite code function
CREATE OR REPLACE FUNCTION public.generate_invite_code(p_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  existing_code TEXT;
  new_code TEXT;
  attempts INTEGER := 0;
BEGIN
  SELECT invite_code INTO existing_code
  FROM public.profiles
  WHERE id = p_user_id;

  IF existing_code IS NOT NULL THEN
    RETURN existing_code;
  END IF;

  LOOP
    new_code := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
    BEGIN
      UPDATE public.profiles
      SET invite_code = new_code
      WHERE id = p_user_id;
      RETURN new_code;
    EXCEPTION WHEN unique_violation THEN
      attempts := attempts + 1;
      IF attempts > 10 THEN
        RAISE EXCEPTION 'Failed to generate unique invite code';
      END IF;
    END;
  END LOOP;
END;
$$;

-- Complete referral function
CREATE OR REPLACE FUNCTION public.complete_referral(p_invitee_id UUID, p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inviter_id UUID;
BEGIN
  SELECT id INTO v_inviter_id
  FROM public.profiles
  WHERE invite_code = p_invite_code;

  IF v_inviter_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_code');
  END IF;

  IF v_inviter_id = p_invitee_id THEN
    RETURN jsonb_build_object('success', false, 'reason', 'self_referral');
  END IF;

  IF EXISTS (SELECT 1 FROM public.referrals WHERE invitee_id = p_invitee_id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'already_invited');
  END IF;

  INSERT INTO public.referrals (inviter_id, invitee_id, invite_code, credits_awarded)
  VALUES (v_inviter_id, p_invitee_id, p_invite_code, 10);

  UPDATE public.profiles
  SET invited_by = v_inviter_id
  WHERE id = p_invitee_id;

  UPDATE public.profiles
  SET credits = credits + 10
  WHERE id = v_inviter_id;

  RETURN jsonb_build_object('success', true, 'inviter_id', v_inviter_id);
END;
$$;
