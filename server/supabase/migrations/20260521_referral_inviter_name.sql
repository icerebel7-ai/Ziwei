-- Allow unauthenticated users to look up an inviter's display name by invite code.
-- Profiles RLS only permits users to read their own row, so a SECURITY DEFINER
-- function is used to bypass RLS for this single, read-only lookup.
CREATE OR REPLACE FUNCTION public.get_inviter_name(p_invite_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_name TEXT;
BEGIN
  SELECT full_name INTO v_name
  FROM public.profiles
  WHERE invite_code = p_invite_code
  LIMIT 1;
  RETURN v_name;
END;
$$;
