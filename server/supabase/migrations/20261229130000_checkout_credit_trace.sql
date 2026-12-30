-- Preserve one debit per draw for referral rewards and result sharing.
UPDATE public.credit_ledger
SET metadata = metadata || '{"allocation_status":"reconciliation_required"}'::jsonb
WHERE kind = 'consume' AND lot_id IS NULL AND NOT (metadata ? 'allocations');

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
  v_allocations JSONB := '[]';
  v_prior public.credit_ledger%ROWTYPE;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_reference_id IS NULL OR p_reference_id = '' THEN RAISE EXCEPTION 'Invalid credit consumption'; END IF;
  SELECT credits INTO v_balance FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  SELECT * INTO v_prior FROM public.credit_ledger WHERE idempotency_key = 'consume:' || p_reference_id;
  IF FOUND THEN
    IF v_prior.user_id IS DISTINCT FROM p_user_id OR v_prior.delta <> -p_amount THEN
      RAISE EXCEPTION 'Credit consumption reference conflict';
    END IF;
    RETURN v_balance;
  END IF;
  IF v_balance IS NULL OR v_balance < p_amount THEN RAISE EXCEPTION 'Insufficient credits'; END IF;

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
    v_allocations := v_allocations || jsonb_build_object('lot_id', v_lot.id, 'credits', v_take);
    v_remaining := v_remaining - v_take;
  END LOOP;
  IF v_remaining <> 0 THEN RAISE EXCEPTION 'Credit lot reconciliation failed'; END IF;

  v_balance := v_balance - p_amount;
  UPDATE public.profiles SET credits = v_balance, updated_at = NOW() WHERE id = p_user_id;
  INSERT INTO public.credit_ledger (user_id, kind, delta, balance_after, reference_type, reference_id, idempotency_key, metadata)
  VALUES (p_user_id, 'consume', -p_amount, v_balance, 'divination', p_reference_id, 'consume:' || p_reference_id,
          jsonb_build_object('allocations', v_allocations));
  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_credits(UUID, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_credits(UUID, INTEGER, TEXT) TO service_role;

-- Earlier checkouts have no evidence of acceptance. Leave both fields null.
ALTER TABLE public.payment_logs
  ADD COLUMN checkout_terms_version text,
  ADD COLUMN checkout_terms_accepted_at timestamptz,
  ADD CONSTRAINT checkout_terms_pair CHECK (
    (checkout_terms_version IS NULL) = (checkout_terms_accepted_at IS NULL)
  );
