-- Keep historical Paddle identifiers while using provider-neutral fields for new payments.
ALTER TABLE public.payment_logs
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'paddle',
  ADD COLUMN IF NOT EXISTS provider_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_checkout_session_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_product_id TEXT,
  ADD COLUMN IF NOT EXISTS provider_webhook_id TEXT,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.payment_logs
SET provider = 'paddle'
WHERE provider IS NULL OR provider = '';

-- Payment records are written only by trusted Edge Functions using service_role.
DROP POLICY IF EXISTS "Service can insert payments" ON public.payment_logs;
DROP POLICY IF EXISTS "Service can update payments" ON public.payment_logs;
CREATE POLICY "Service can insert payments" ON public.payment_logs
  FOR INSERT TO service_role WITH CHECK (true);
CREATE POLICY "Service can update payments" ON public.payment_logs
  FOR UPDATE TO service_role USING (true) WITH CHECK (true);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_provider_payment
  ON public.payment_logs(provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_provider_checkout
  ON public.payment_logs(provider, provider_checkout_session_id)
  WHERE provider_checkout_session_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_provider_webhook
  ON public.payment_logs(provider, provider_webhook_id)
  WHERE provider_webhook_id IS NOT NULL;

-- Atomically marks one verified payment complete and grants its recorded credits once.
CREATE OR REPLACE FUNCTION public.complete_dodo_payment(
  p_payment_id UUID,
  p_user_id UUID,
  p_package_id TEXT,
  p_provider_payment_id TEXT,
  p_provider_webhook_id TEXT,
  p_amount NUMERIC,
  p_currency TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_credits INTEGER;
BEGIN
  UPDATE public.payment_logs
  SET status = 'completed',
      provider_payment_id = p_provider_payment_id,
      provider_webhook_id = p_provider_webhook_id,
      updated_at = NOW()
  WHERE id = p_payment_id
    AND user_id = p_user_id
    AND package_id = p_package_id
    AND provider = 'dodo'
    AND status = 'pending'
    AND amount = p_amount
    AND upper(currency) = upper(p_currency)
    AND (provider_payment_id IS NULL OR provider_payment_id = p_provider_payment_id)
  RETURNING credits INTO v_credits;

  IF v_credits IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
  SET credits = credits + v_credits,
      updated_at = NOW()
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for payment';
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_dodo_payment(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_dodo_payment(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_dodo_payment(UUID, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO service_role;
