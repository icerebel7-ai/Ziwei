-- increment_credits: atomically add credits to a user's profile
CREATE OR REPLACE FUNCTION public.increment_credits(p_user_id UUID, p_amount INTEGER)
RETURNS void AS $$
BEGIN
  UPDATE public.profiles
  SET credits = credits + p_amount
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Index for webhook lookups by paddle_transaction_id
CREATE INDEX IF NOT EXISTS idx_payment_logs_paddle_txn_id
  ON public.payment_logs(paddle_transaction_id);

-- Track when payment status changes
ALTER TABLE public.payment_logs
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
