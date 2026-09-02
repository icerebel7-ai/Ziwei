-- Dodo may use Adaptive Currency at checkout. Keep the catalog/base amount on
-- payment_logs.amount/currency and record the signed provider charge separately.
ALTER TABLE public.payment_logs
  ADD COLUMN IF NOT EXISTS provider_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS provider_currency TEXT;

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
    OR v_payment.provider <> 'dodo'
    OR v_payment.environment IS DISTINCT FROM p_environment
    OR (v_payment.provider_payment_id IS NOT NULL AND v_payment.provider_payment_id <> p_provider_payment_id)
    OR p_amount <= 0 OR p_currency !~ '^[A-Z]{3}$'
  THEN
    RETURN jsonb_build_object('result', 'reconciliation_failed');
  END IF;

  IF v_payment.status <> 'completed' THEN
    UPDATE public.payment_logs
    SET status = 'completed', fulfillment_status = 'pending',
        provider_payment_id = p_provider_payment_id,
        provider_webhook_id = p_provider_webhook_id,
        provider_amount = p_amount,
        provider_currency = upper(p_currency),
        updated_at = NOW()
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
