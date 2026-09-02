-- Payment flow v2: make each checkout attempt independently recoverable and
-- separate provider payment state from credit fulfillment state.
ALTER TABLE public.payment_logs
  ADD COLUMN IF NOT EXISTS checkout_attempt_id UUID,
  ADD COLUMN IF NOT EXISTS environment TEXT,
  ADD COLUMN IF NOT EXISTS checkout_url TEXT,
  ADD COLUMN IF NOT EXISTS fulfillment_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS credited_at TIMESTAMPTZ;

UPDATE public.payment_logs
SET fulfillment_status = CASE WHEN status = 'completed' THEN 'fulfilled' ELSE 'pending' END
WHERE fulfillment_status = 'pending';

ALTER TABLE public.payment_logs
  ADD CONSTRAINT payment_logs_environment_check
    CHECK (environment IS NULL OR environment IN ('test_mode', 'live_mode')),
  ADD CONSTRAINT payment_logs_fulfillment_status_check
    CHECK (fulfillment_status IN ('pending', 'fulfilled', 'failed', 'reconciliation_required'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_logs_checkout_attempt
  ON public.payment_logs(user_id, checkout_attempt_id)
  WHERE checkout_attempt_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_logs_active_user
  ON public.payment_logs(user_id, updated_at DESC)
  WHERE provider = 'dodo' AND status IN ('pending', 'processing');

-- A verified success is allowed to supersede an earlier failed/cancelled event.
-- The credit lot and ledger unique keys keep duplicate/late webhooks idempotent.
CREATE OR REPLACE FUNCTION public.complete_dodo_payment(
  p_payment_id UUID, p_user_id UUID, p_package_id TEXT, p_provider_payment_id TEXT,
  p_provider_webhook_id TEXT, p_amount NUMERIC, p_currency TEXT, p_environment TEXT
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_payment public.payment_logs%ROWTYPE;
  v_balance INTEGER;
  v_lot_id UUID;
BEGIN
  SELECT * INTO v_payment FROM public.payment_logs
  WHERE id = p_payment_id FOR UPDATE;

  IF NOT FOUND OR v_payment.user_id <> p_user_id OR v_payment.package_id <> p_package_id
    OR v_payment.provider <> 'dodo' OR v_payment.amount <> p_amount
    OR upper(v_payment.currency) <> upper(p_currency)
    OR v_payment.environment IS DISTINCT FROM p_environment
    OR (v_payment.provider_payment_id IS NOT NULL AND v_payment.provider_payment_id <> p_provider_payment_id)
  THEN
    RETURN jsonb_build_object('result', 'reconciliation_failed');
  END IF;

  IF v_payment.status <> 'completed' THEN
    UPDATE public.payment_logs
    SET status = 'completed', fulfillment_status = 'pending',
        provider_payment_id = p_provider_payment_id,
        provider_webhook_id = p_provider_webhook_id, updated_at = NOW()
    WHERE id = p_payment_id;
  END IF;

  SELECT id INTO v_lot_id FROM public.credit_lots
  WHERE idempotency_key = 'purchase:' || p_payment_id::text;

  IF v_lot_id IS NULL THEN
    INSERT INTO public.credit_lots
      (user_id, source_kind, payment_id, original_credits, available_credits,
       refundable_credits, idempotency_key)
    VALUES
      (p_user_id, 'purchase', p_payment_id, v_payment.credits, v_payment.credits,
       v_payment.credits, 'purchase:' || p_payment_id::text)
    RETURNING id INTO v_lot_id;

    UPDATE public.profiles SET credits = credits + v_payment.credits, updated_at = NOW()
    WHERE id = p_user_id RETURNING credits INTO v_balance;
    IF v_balance IS NULL THEN RAISE EXCEPTION 'Profile not found for payment'; END IF;

    INSERT INTO public.credit_ledger
      (user_id, lot_id, kind, delta, balance_after, reference_type, reference_id, idempotency_key)
    VALUES
      (p_user_id, v_lot_id, 'grant', v_payment.credits, v_balance, 'payment',
       p_payment_id::text, 'purchase-grant:' || p_payment_id::text);
  ELSE
    SELECT credits INTO v_balance FROM public.profiles WHERE id = p_user_id;
  END IF;

  UPDATE public.payment_logs
  SET fulfillment_status = 'fulfilled', credited_at = COALESCE(credited_at, NOW()), updated_at = NOW()
  WHERE id = p_payment_id;

  RETURN jsonb_build_object('result', 'fulfilled', 'credits', v_balance);
END;
$$;

REVOKE ALL ON FUNCTION public.complete_dodo_payment(UUID,UUID,TEXT,TEXT,TEXT,NUMERIC,TEXT,TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_dodo_payment(UUID,UUID,TEXT,TEXT,TEXT,NUMERIC,TEXT,TEXT)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_payment_snapshot(p_payment_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'paymentId', p.id,
    'packageId', p.package_id,
    'status', p.status,
    'fulfillmentStatus', p.fulfillment_status,
    'creditsGranted', CASE WHEN p.fulfillment_status = 'fulfilled' THEN p.credits ELSE 0 END,
    'creditedAt', p.credited_at,
    'profileCredits', pr.credits,
    'updatedAt', p.updated_at
  )
  FROM public.payment_logs p
  JOIN public.profiles pr ON pr.id = p.user_id
  WHERE p.id = p_payment_id AND p.user_id = auth.uid() AND p.provider = 'dodo';
$$;

REVOKE ALL ON FUNCTION public.get_payment_snapshot(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_payment_snapshot(UUID) TO authenticated;
