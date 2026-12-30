-- A payment outside the registration window has no commission. Older notices
-- for a reviewed dispute still need the channel payment time as a lower bound.
-- Preserve the legacy commission clock and all terminal fact checks.
DO $$
DECLARE
  body text := pg_get_functiondef(
    'public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamptz)'::regprocedure);
  anchor text := 'JOIN public.affiliate_commissions ac ON ac.payment_id=p.id WHERE p.environment=p_environment AND p.provider_payment_id=p_provider_payment_id AND ac.paid_at<=p_occurred_at';
BEGIN
  IF array_length(string_to_array(body,anchor),1) <> 2 THEN
    RAISE EXCEPTION 'Unexpected dispute occurrence guard';
  END IF;
  EXECUTE replace(body,anchor,$patch$LEFT JOIN public.affiliate_commissions ac ON ac.payment_id=p.id
              WHERE p.environment=p_environment AND p.provider_payment_id=p_provider_payment_id
                AND CASE WHEN ac.id IS NULL THEN p.provider_paid_at ELSE ac.paid_at END <= p_occurred_at$patch$);
END $$;
