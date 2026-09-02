-- Trusted credit accounting for paid lots, one-time signup trials and consumption.
CREATE TABLE public.credit_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('purchase','signup_trial','referral_reward','legacy','admin_adjustment','service_compensation')),
  payment_id UUID REFERENCES public.payment_logs(id) ON DELETE RESTRICT,
  original_credits INTEGER NOT NULL CHECK (original_credits > 0),
  available_credits INTEGER NOT NULL CHECK (available_credits >= 0),
  refundable_credits INTEGER NOT NULL DEFAULT 0 CHECK (refundable_credits >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','refund_pending','refunded','reconciliation_required')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT credit_lots_balances_valid CHECK (
    refundable_credits <= available_credits AND available_credits <= original_credits
  )
);

CREATE UNIQUE INDEX credit_lots_payment_id_idx ON public.credit_lots(payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX credit_lots_user_fifo_idx ON public.credit_lots(user_id, status, created_at, id);

CREATE TABLE public.credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lot_id UUID REFERENCES public.credit_lots(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('grant','consume','freeze','unfreeze','refund','admin_adjustment')),
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reference_type TEXT,
  reference_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX credit_ledger_user_created_idx ON public.credit_ledger(user_id, created_at DESC);
CREATE INDEX credit_ledger_lot_id_idx ON public.credit_ledger(lot_id);

ALTER TABLE public.credit_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own credit lots" ON public.credit_lots FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can view own credit ledger" ON public.credit_ledger FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.credit_lots FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.credit_ledger FROM anon, authenticated;

-- Existing aggregate balances cannot be reconstructed reliably, so preserve them as non-refundable legacy lots.
INSERT INTO public.credit_lots (
  user_id, source_kind, original_credits, available_credits, refundable_credits, idempotency_key
)
SELECT id, 'legacy', credits, credits, 0, 'legacy:' || id::text
FROM public.profiles
WHERE credits > 0
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO public.credit_ledger (user_id, lot_id, kind, delta, balance_after, reference_type, idempotency_key)
SELECT l.user_id, l.id, 'grant', l.original_credits, p.credits, 'migration', 'legacy-grant:' || l.user_id::text
FROM public.credit_lots l
JOIN public.profiles p ON p.id = l.user_id
WHERE l.source_kind = 'legacy'
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO public.ai_configs (key, value)
VALUES ('credit_v2_started_at', NOW()::text)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.claim_signup_trial()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_lot_id UUID;
  v_balance INTEGER;
BEGIN
  IF v_user_id IS NULL OR NOT EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN public.profiles p ON p.id = u.id
    WHERE u.id = v_user_id
      AND u.email_confirmed_at IS NOT NULL
      AND p.created_at >= (SELECT value::timestamptz FROM public.ai_configs WHERE key = 'credit_v2_started_at')
  ) THEN RAISE EXCEPTION 'Verified account required'; END IF;

  INSERT INTO public.credit_lots (
    user_id, source_kind, original_credits, available_credits, refundable_credits, idempotency_key
  ) VALUES (v_user_id, 'signup_trial', 10, 10, 0, 'signup-trial:' || v_user_id::text)
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO v_lot_id;

  IF v_lot_id IS NOT NULL THEN
    UPDATE public.profiles SET credits = credits + 10, updated_at = NOW()
    WHERE id = v_user_id RETURNING credits INTO v_balance;
    INSERT INTO public.credit_ledger (user_id, lot_id, kind, delta, balance_after, reference_type, idempotency_key)
    VALUES (v_user_id, v_lot_id, 'grant', 10, v_balance, 'signup_trial', 'signup-trial-grant:' || v_user_id::text);
  ELSE
    SELECT credits INTO v_balance FROM public.profiles WHERE id = v_user_id;
  END IF;
  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_signup_trial() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_signup_trial() TO authenticated;

CREATE OR REPLACE FUNCTION public.consume_credits(
  p_user_id UUID,
  p_amount INTEGER,
  p_reference_id TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INTEGER;
  v_remaining INTEGER := p_amount;
  v_take INTEGER;
  v_lot RECORD;
BEGIN
  IF p_amount <= 0 OR p_reference_id IS NULL OR p_reference_id = '' THEN RAISE EXCEPTION 'Invalid credit consumption'; END IF;
  SELECT credits INTO v_balance FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF v_balance IS NULL OR v_balance < p_amount THEN RAISE EXCEPTION 'Insufficient credits'; END IF;
  IF EXISTS (SELECT 1 FROM public.credit_ledger WHERE idempotency_key = 'consume:' || p_reference_id) THEN RETURN v_balance; END IF;

  FOR v_lot IN
    SELECT id, available_credits FROM public.credit_lots
    WHERE user_id = p_user_id AND status = 'active' AND available_credits > 0
    ORDER BY (source_kind = 'purchase') DESC, created_at, id FOR UPDATE
  LOOP
    EXIT WHEN v_remaining = 0;
    v_take := LEAST(v_remaining, v_lot.available_credits);
    UPDATE public.credit_lots SET available_credits = available_credits - v_take,
      refundable_credits = LEAST(refundable_credits, available_credits - v_take), updated_at = NOW()
    WHERE id = v_lot.id;
    v_remaining := v_remaining - v_take;
  END LOOP;
  IF v_remaining <> 0 THEN RAISE EXCEPTION 'Credit lot reconciliation failed'; END IF;

  v_balance := v_balance - p_amount;
  UPDATE public.profiles SET credits = v_balance, updated_at = NOW() WHERE id = p_user_id;
  INSERT INTO public.credit_ledger (user_id, kind, delta, balance_after, reference_type, reference_id, idempotency_key)
  VALUES (p_user_id, 'consume', -p_amount, v_balance, 'divination', p_reference_id, 'consume:' || p_reference_id);
  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_credits(UUID, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_credits(UUID, INTEGER, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_dodo_payment(
  p_payment_id UUID, p_user_id UUID, p_package_id TEXT, p_provider_payment_id TEXT,
  p_provider_webhook_id TEXT, p_amount NUMERIC, p_currency TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_credits INTEGER; v_balance INTEGER; v_lot_id UUID;
BEGIN
  UPDATE public.payment_logs SET status='completed', provider_payment_id=p_provider_payment_id,
    provider_webhook_id=p_provider_webhook_id, updated_at=NOW()
  WHERE id=p_payment_id AND user_id=p_user_id AND package_id=p_package_id AND provider='dodo'
    AND status='pending' AND amount=p_amount AND upper(currency)=upper(p_currency)
    AND (provider_payment_id IS NULL OR provider_payment_id=p_provider_payment_id)
  RETURNING credits INTO v_credits;
  IF v_credits IS NULL THEN RETURN FALSE; END IF;

  INSERT INTO public.credit_lots (user_id,source_kind,payment_id,original_credits,available_credits,refundable_credits,idempotency_key)
  VALUES (p_user_id,'purchase',p_payment_id,v_credits,v_credits,v_credits,'purchase:' || p_payment_id::text)
  RETURNING id INTO v_lot_id;
  UPDATE public.profiles SET credits=credits+v_credits,updated_at=NOW() WHERE id=p_user_id RETURNING credits INTO v_balance;
  IF v_balance IS NULL THEN RAISE EXCEPTION 'Profile not found for payment'; END IF;
  INSERT INTO public.credit_ledger (user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
  VALUES (p_user_id,v_lot_id,'grant',v_credits,v_balance,'payment',p_payment_id::text,'purchase-grant:' || p_payment_id::text);
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_dodo_payment(UUID,UUID,TEXT,TEXT,TEXT,NUMERIC,TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_dodo_payment(UUID,UUID,TEXT,TEXT,TEXT,NUMERIC,TEXT) TO service_role;

-- Keep profile editing narrow; credits and role must never be writable from the browser.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, language, daily_fortune_claimed_at, invite_code, invited_by, updated_at) ON public.profiles TO authenticated;
GRANT SELECT ON public.credit_lots, public.credit_ledger TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_update_user_role(p_user_id UUID, p_role TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF p_role NOT IN ('user','admin') THEN RAISE EXCEPTION 'Invalid role'; END IF;
  UPDATE public.profiles SET role = p_role, updated_at = NOW() WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_user_role(UUID,TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_role(UUID,TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_user_credits(p_user_id UUID, p_credits INTEGER)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_current INTEGER; v_delta INTEGER; v_lot_id UUID; v_key TEXT := gen_random_uuid()::text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin required'; END IF;
  IF p_credits < 0 THEN RAISE EXCEPTION 'Credits cannot be negative'; END IF;
  SELECT credits INTO v_current FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF v_current IS NULL THEN RAISE EXCEPTION 'Profile not found'; END IF;
  v_delta := p_credits - v_current;
  IF v_delta > 0 THEN
    INSERT INTO public.credit_lots (user_id,source_kind,original_credits,available_credits,refundable_credits,idempotency_key)
    VALUES (p_user_id,'admin_adjustment',v_delta,v_delta,0,'admin-adjustment:' || v_key) RETURNING id INTO v_lot_id;
    UPDATE public.profiles SET credits=p_credits,updated_at=NOW() WHERE id=p_user_id;
    INSERT INTO public.credit_ledger (user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
    VALUES (p_user_id,v_lot_id,'admin_adjustment',v_delta,p_credits,'admin',auth.uid()::text,'admin-ledger:' || v_key);
  ELSIF v_delta < 0 THEN
    PERFORM public.consume_credits(p_user_id, -v_delta, 'admin:' || v_key);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_user_credits(UUID,INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_credits(UUID,INTEGER) TO authenticated;
