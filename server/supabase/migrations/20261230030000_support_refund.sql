ALTER TABLE private.order_refunds ADD COLUMN accepted_by uuid, ADD COLUMN intake text, ADD COLUMN closed_by uuid;

-- Share the #14 locking and eligibility path. Only the owner wrapper derives u from auth.uid().
CREATE FUNCTION private.accept_order_refund(p_payment_id uuid,u uuid,staff uuid,proof text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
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
  INSERT INTO private.order_refunds(payment_id,accepted_at,previously_held,accepted_by,intake) VALUES(p.id,accepted,c.state IS NOT DISTINCT FROM 'held',staff,proof);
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
REVOKE ALL ON FUNCTION private.accept_order_refund(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.request_order_refund(p_payment_id uuid) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  SELECT private.accept_order_refund(p_payment_id,auth.uid(),NULL,NULL)
$$;

CREATE FUNCTION public.support_order_refund(p_payment_id uuid,p_action text,p_evidence text,p_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid := auth.uid();
  p public.payment_logs;
  result jsonb;
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id=actor AND role='admin') THEN
    RAISE EXCEPTION 'Admin required';
  END IF;
  IF p_action='pending' THEN
    RETURN (SELECT coalesce(jsonb_agg(payment_id ORDER BY accepted_at),'[]'::jsonb)
      FROM private.order_refunds WHERE status='pending');
  END IF;
  SELECT * INTO p FROM public.payment_logs WHERE id=p_payment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order unavailable'; END IF;
  IF p_action='email' THEN
    IF nullif(trim(p_evidence),'') IS NULL THEN RAISE EXCEPTION 'Evidence required'; END IF;
    IF NOT EXISTS (SELECT FROM auth.users WHERE id=p.user_id AND lower(email)=lower(nullif(trim(p_email),''))) THEN
      RAISE EXCEPTION 'Mismatch';
    END IF;
    PERFORM private.accept_order_refund(p.id,p.user_id,actor,trim(p_evidence));
  ELSIF p_action IN ('rejected','refunded') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
    UPDATE private.order_refunds SET closed_by=actor WHERE payment_id=p.id AND status='pending';
    PERFORM public.close_order_refund(p.id,p_action,trim(p_evidence));
  ELSIF p_action IS DISTINCT FROM 'lookup' THEN
    RAISE EXCEPTION 'Invalid action';
  END IF;
  SELECT jsonb_build_object('payment_id',p.id,'provider_id',p.provider_payment_id,
    'paid_at',p.provider_paid_at,'amount',p.provider_amount,'currency',p.provider_currency,
    'environment',p.environment,'credits',p.credits,'balance',b.credits,
    'source',CASE WHEN r.payment_id IS NULL THEN NULL WHEN r.accepted_by IS NULL THEN 'site' ELSE 'email' END,
    'closed_by',r.closed_by,'events',(SELECT coalesce(jsonb_agg(jsonb_build_object(
      'type',e.event_type,'amount_minor',e.amount_minor,'currency',e.currency,
      'occurred_at',e.occurred_at,'resolved',e.resolved,'conflict',e.fact_conflict) ORDER BY e.occurred_at),'[]'::jsonb)
      FROM public.affiliate_provider_events e WHERE e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id),
    'intake',r.intake,'accepted_by',CASE WHEN r.payment_id IS NOT NULL THEN coalesce(r.accepted_by,p.user_id) END,
    'status',r.status,'accepted_at',r.accepted_at,'closed_at',r.closed_at,'decision',r.evidence)
  INTO result FROM public.profiles b LEFT JOIN private.order_refunds r ON r.payment_id=p.id
  WHERE b.id=p.user_id;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.support_order_refund(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.support_order_refund(uuid,text,text,text) TO authenticated;
