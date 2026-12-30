-- One case per purchase. Exceptions and appeals go to support.
CREATE TABLE private.order_refunds (
  payment_id uuid PRIMARY KEY REFERENCES public.payment_logs(id),
  accepted_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','rejected','refunded')),
  previously_held boolean NOT NULL,
  closed_at timestamptz,
  evidence text
);
REVOKE ALL ON private.order_refunds FROM PUBLIC,anon,authenticated;

-- Net verification and late commission capture cannot lift an open refund hold.
CREATE FUNCTION private.keep_order_refund_hold() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF EXISTS (SELECT FROM private.order_refunds WHERE payment_id=NEW.payment_id AND status='pending') THEN
    NEW.state := 'held';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER keep_order_refund_hold BEFORE INSERT OR UPDATE ON public.affiliate_commissions
FOR EACH ROW EXECUTE FUNCTION private.keep_order_refund_hold();

CREATE FUNCTION private.can_request_refund(p public.payment_logs,l public.credit_lots,t timestamptz)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path='' AS $$
 SELECT p.status='completed' AND p.fulfillment_status='fulfilled' AND p.provider='dodo'
   AND p.provider_payment_id IS NOT NULL AND p.provider_paid_at<=t AND t<p.provider_paid_at+interval '336 hours'
   AND l.payment_id=p.id AND l.user_id=p.user_id AND l.source_kind='purchase' AND l.status='active'
   AND l.original_credits=p.credits AND l.available_credits=p.credits AND l.refundable_credits=p.credits
   AND NOT private.affiliate_payment_fact_blocked(p.id)
   AND NOT private.affiliate_payment_has_unresolved_events(p.id)
   AND NOT EXISTS (SELECT FROM public.affiliate_provider_events e WHERE e.environment=p.environment
     AND e.provider_payment_id=p.provider_payment_id AND e.event_type IN ('refund.succeeded','dispute.lost','dispute.accepted','dispute.expired'))
$$;

REVOKE ALL ON FUNCTION private.can_request_refund(public.payment_logs,public.credit_lots,timestamptz)
  FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.request_order_refund(p_payment_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  u uuid := auth.uid();
  p public.payment_logs;
  l public.credit_lots;
  c public.affiliate_commissions;
  balance int;
  prior text;
  accepted timestamptz;
BEGIN
  IF NOT EXISTS (SELECT FROM public.payment_logs WHERE id=p_payment_id AND user_id=u) THEN
    RAISE EXCEPTION 'Order unavailable';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
  SELECT * INTO p FROM public.payment_logs WHERE id=p_payment_id AND user_id=u FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order unavailable'; END IF;
  SELECT status INTO prior FROM private.order_refunds WHERE payment_id=p.id;
  IF FOUND THEN RETURN prior; END IF;
  SELECT credits INTO balance FROM public.profiles WHERE id=u FOR UPDATE;
  SELECT * INTO l FROM public.credit_lots WHERE payment_id=p.id FOR UPDATE;
  SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=p.id FOR UPDATE;
  IF c.id IS NOT NULL THEN
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
  END IF;
  accepted := clock_timestamp();
  IF private.can_request_refund(p,l,accepted) IS NOT TRUE OR balance IS NULL OR balance<p.credits THEN
    RAISE EXCEPTION 'Order ineligible';
  END IF;
  INSERT INTO private.order_refunds(payment_id,accepted_at,previously_held) VALUES(p.id,accepted,c.state IS NOT DISTINCT FROM 'held');
  UPDATE public.credit_lots SET status='refund_pending',updated_at=accepted WHERE id=l.id;
  UPDATE public.profiles SET credits=credits-p.credits,updated_at=accepted WHERE id=u RETURNING credits INTO balance;
  INSERT INTO public.credit_ledger(user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
    VALUES(u,l.id,'freeze',-p.credits,balance,'payment',p.id::text,'freeze:'||p.id);
  IF c.id IS NOT NULL THEN
    UPDATE public.affiliate_commissions SET state='held' WHERE id=c.id;
    -- Same cancellation boundary as provider events. Preserve occupied references.
    WITH affected AS (
      UPDATE public.affiliate_batches b SET status=CASE WHEN b.status='submitted' THEN 'unknown' ELSE 'failed' END
      WHERE b.id IN (SELECT batch_id FROM public.affiliate_ledger WHERE commission_id=c.id)
        AND b.status IN ('draft','approved','submitted')
      RETURNING b.id,b.status
    )
    UPDATE public.affiliate_ledger a SET batch_id=NULL FROM affected b WHERE b.status='failed' AND a.batch_id=b.id;
  END IF;
  RETURN 'pending';
END $$;
REVOKE ALL ON FUNCTION public.request_order_refund(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_order_refund(uuid) TO authenticated;

-- Service-only adjudication, never initiates a transfer. Finance owns the
-- cumulative reversal. Do not close a commissioned sale ahead of that review.
CREATE FUNCTION public.close_order_refund(p_payment_id uuid,p_status text,p_evidence text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  p public.payment_logs;
  r private.order_refunds;
  c public.affiliate_commissions;
  l public.credit_lots;
  balance int;
  rejected boolean := p_status='rejected';
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
  SELECT * INTO p FROM public.payment_logs WHERE id=p_payment_id FOR UPDATE;
  SELECT * INTO r FROM private.order_refunds WHERE payment_id=p.id FOR UPDATE;
  IF NOT FOUND OR p_status IS NULL OR p_status NOT IN ('rejected','refunded') OR nullif(trim(p_evidence),'') IS NULL THEN
    RAISE EXCEPTION 'Invalid refund decision';
  END IF;
  IF r.status<>'pending' THEN
    IF r.status<>p_status OR r.evidence<>p_evidence THEN RAISE EXCEPTION 'Decision conflict'; END IF;
    RETURN r.status;
  END IF;
  SELECT credits INTO balance FROM public.profiles WHERE id=p.user_id FOR UPDATE;
  SELECT * INTO l FROM public.credit_lots WHERE payment_id=p.id AND status='refund_pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing frozen lot'; END IF;
  SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=p.id FOR UPDATE;
  -- Orders outside attribution have no affiliate finance review. Only a
  -- single signed full refund can reconcile these without a commission.
  IF NOT rejected AND c.id IS NULL THEN
    IF (SELECT count(DISTINCT e.provider_event_id) FROM public.affiliate_provider_events e
        WHERE e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id
          AND e.event_type='refund.succeeded' AND NOT e.fact_conflict AND e.occurred_at>=p.provider_paid_at
          AND e.amount_minor=p.provider_amount*100 AND e.currency=p.provider_currency
          AND nullif(trim(e.provider_event_id),'') IS NOT NULL)<>1 THEN
      RAISE EXCEPTION 'Reconciliation required';
    END IF;
    UPDATE public.affiliate_provider_events e SET resolved=true
      WHERE e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id
        AND e.event_type='refund.succeeded' AND NOT e.fact_conflict AND e.occurred_at>=p.provider_paid_at
        AND e.amount_minor=p.provider_amount*100 AND e.currency=p.provider_currency
        AND nullif(trim(e.provider_event_id),'') IS NOT NULL;
  END IF;
  IF private.affiliate_payment_has_unresolved_events(p.id) OR private.affiliate_payment_fact_blocked(p.id)
    OR (rejected AND EXISTS (SELECT FROM public.affiliate_provider_events e WHERE e.environment=p.environment
      AND e.provider_payment_id=p.provider_payment_id AND e.event_type IN ('refund.succeeded','dispute.lost','dispute.accepted','dispute.expired')))
    OR (NOT rejected AND c.id IS NOT NULL AND (c.refunded_gross_minor IS DISTINCT FROM c.gross_minor
      OR c.commission_minor IS NULL OR c.reversed_minor IS DISTINCT FROM c.commission_minor)) THEN
    RAISE EXCEPTION 'Reconciliation required';
  END IF;
  UPDATE private.order_refunds SET status=p_status,evidence=p_evidence,closed_at=clock_timestamp() WHERE payment_id=p.id;
  IF rejected THEN
    UPDATE public.profiles SET credits=credits+l.original_credits,updated_at=now() WHERE id=p.user_id RETURNING credits INTO balance;
    UPDATE public.credit_lots SET status='active',updated_at=now() WHERE id=l.id;
  ELSE
    UPDATE public.credit_lots SET status='refunded',available_credits=0,refundable_credits=0,updated_at=now() WHERE id=l.id;
  END IF;
  INSERT INTO public.credit_ledger(user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
    VALUES(p.user_id,l.id,CASE WHEN rejected THEN 'unfreeze' ELSE 'refund' END,
      CASE WHEN rejected THEN l.original_credits ELSE 0 END,balance,'payment',p.id::text,'refund-close:'||p.id);
  IF NOT r.previously_held THEN
    UPDATE public.affiliate_commissions SET state=CASE WHEN net_minor IS NULL THEN 'pending_net' ELSE 'verified' END WHERE id=c.id;
  END IF;
  RETURN p_status;
END $$;
REVOKE ALL ON FUNCTION public.close_order_refund(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.close_order_refund(uuid,text,text) TO service_role;

CREATE FUNCTION public.my_refund_orders()
RETURNS TABLE(payment_id uuid,ordered_at timestamptz,credits int,eligible boolean,refund_status text)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  SELECT p.id,p.created_at,p.credits,
    r.payment_id IS NULL AND private.can_request_refund(p,l,statement_timestamp()) IS TRUE,r.status
  FROM public.payment_logs p
  LEFT JOIN public.credit_lots l ON l.payment_id=p.id
  LEFT JOIN private.order_refunds r ON r.payment_id=p.id
  WHERE p.user_id=auth.uid() ORDER BY p.created_at DESC,p.id
$$;
REVOKE ALL ON FUNCTION public.my_refund_orders() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_refund_orders() TO authenticated;
