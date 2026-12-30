ALTER TABLE private.order_refunds DROP CONSTRAINT order_refunds_status_check,
 ADD CHECK(status IN ('pending','rejected','refunded','partial','chargeback'));

CREATE TABLE private.order_losses(
 payment_id uuid REFERENCES public.payment_logs, total bigint, remaining_net bigint,
 policy text NOT NULL, credits int NOT NULL, reversed_minor bigint NOT NULL,
 actor uuid NOT NULL, evidence text NOT NULL, reviewed_at timestamptz DEFAULT now(),
 refunds bigint NOT NULL, disputes bigint NOT NULL,
 PRIMARY KEY(payment_id,refunds,disputes)
);
REVOKE ALL ON private.order_losses FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.reconcile_order_loss(p_id uuid,p_total bigint,p_net bigint,p_policy text,p_proof text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 p public.payment_logs; c public.affiliate_commissions; l public.credit_lots;
 prior private.order_losses; r private.order_refunds;
 gross bigint; refunds bigint; disputes bigint; target bigint:=0;
 balance int; removed int; change int; adjustment int; outcome text;
BEGIN
 IF NOT EXISTS(SELECT FROM public.profiles WHERE id=auth.uid() AND role='admin') THEN RAISE EXCEPTION 'Admin required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
 SELECT * INTO STRICT p FROM public.payment_logs WHERE id=p_id FOR UPDATE;
 SELECT credits INTO STRICT balance FROM public.profiles WHERE id=p.user_id FOR UPDATE;
 SELECT * INTO STRICT l FROM public.credit_lots WHERE payment_id=p_id FOR UPDATE;
 SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=p_id FOR UPDATE;
 SELECT * INTO r FROM private.order_refunds WHERE payment_id=p_id;
 SELECT * INTO prior FROM private.order_losses WHERE payment_id=p_id ORDER BY total DESC,reviewed_at DESC LIMIT 1;
 gross:=p.provider_amount*100;
 IF (p.environment='test_mode' AND p.provider_currency='USD' AND gross>0 AND p.provider_paid_at IS NOT NULL
   AND p_total BETWEEN 1 AND gross AND p_net>=0 AND p_policy IN ('retained','proportional')
   AND length(trim(p_proof))>0 AND l.original_credits=p.credits) IS NOT TRUE
   OR private.affiliate_payment_fact_blocked(p_id) OR EXISTS(
    SELECT FROM public.affiliate_provider_events e WHERE e.environment=p.environment
    AND (e.provider_payment_id=p.provider_payment_id OR p.provider_payment_id=ANY(e.conflict_payment_ids))
    AND (e.fact_conflict OR (e.event_type<>'refund.failed' AND
     (nullif(trim(e.provider_event_id),'') IS NULL OR e.currency IS DISTINCT FROM 'USD'
      OR e.amount_minor IS NULL OR e.amount_minor NOT BETWEEN 1 AND gross
      OR e.occurred_at IS NULL OR e.occurred_at NOT BETWEEN p.provider_paid_at AND now()+interval '5 minutes'
      OR (NOT e.resolved AND e.event_type NOT IN ('refund.succeeded','dispute.lost','dispute.accepted','dispute.expired')
       AND NOT EXISTS(SELECT FROM public.affiliate_provider_events t WHERE e.event_type LIKE 'dispute.%'
        AND t.environment=e.environment AND t.provider_payment_id=e.provider_payment_id AND t.provider_event_id=e.provider_event_id
        AND t.event_type IN ('dispute.lost','dispute.accepted','dispute.expired') AND t.amount_minor=e.amount_minor
        AND t.occurred_at>=e.occurred_at AND e.event_type NOT IN ('dispute.won','dispute.cancelled')))))))
 THEN RAISE EXCEPTION 'Reconciliation required'; END IF;
 SELECT coalesce(sum(amount) FILTER(WHERE refund),0),coalesce(sum(amount) FILTER(WHERE NOT refund),0)
 INTO refunds,disputes FROM (
  SELECT event_type='refund.succeeded' refund,provider_event_id,max(amount_minor) amount
  FROM public.affiliate_provider_events WHERE environment=p.environment AND provider_payment_id=p.provider_payment_id
  AND event_type IN ('refund.succeeded','dispute.lost','dispute.accepted','dispute.expired')
  GROUP BY 1,2
 ) facts;
 -- The reviewer attests the union. Neither component can exceed it.
 IF p_total NOT BETWEEN greatest(refunds,disputes,prior.total,c.refunded_gross_minor) AND refunds+disputes
 OR (prior.policy IS NOT NULL AND prior.policy<>p_policy)
 OR EXISTS(SELECT FROM public.affiliate_provider_events WHERE environment=p.environment AND provider_payment_id=p.provider_payment_id
   AND event_type IN ('dispute.won','dispute.cancelled','dispute.lost','dispute.accepted','dispute.expired')
   GROUP BY provider_event_id HAVING count(DISTINCT event_type)>1)
 THEN RAISE EXCEPTION 'Mismatch'; END IF;
 IF c.id IS NOT NULL THEN
  PERFORM FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
  IF (c.simulation AND c.gross_minor=gross AND c.currency='USD' AND c.commission_minor IS NOT NULL
    AND p_net=CASE WHEN p_policy='proportional' THEN round(c.net_minor::numeric*(gross-p_total)/gross)
       ELSE greatest(0,c.net_minor-p_total) END) IS NOT TRUE THEN RAISE EXCEPTION 'Mismatch'; END IF;
  target:=c.commission_minor-round(p_net::numeric*(c.rule_snapshot->>'rate_bps')::int/10000);
  IF target IS NULL OR target<c.reversed_minor THEN RAISE EXCEPTION 'Mismatch'; END IF;
 ELSIF p_net<>0 THEN RAISE EXCEPTION 'Mismatch'; END IF;
 outcome:=CASE WHEN disputes>0 THEN 'chargeback' WHEN p_total=gross THEN 'refunded' ELSE 'partial' END;
 IF (prior.refunds,prior.disputes)=(refunds,disputes) THEN
   IF (prior.total,prior.evidence) IS DISTINCT FROM (p_total,trim(p_proof)) THEN RAISE EXCEPTION 'Decision conflict'; END IF;
   RETURN public.support_order_refund(p_id,'lookup','','')||jsonb_build_object('reversed_minor',target);
 END IF;
 removed:=round(l.original_credits::numeric*p_total/gross);
 change:=removed-coalesce(prior.credits,CASE WHEN l.status='refunded' THEN l.original_credits ELSE 0 END);
 adjustment:=CASE WHEN l.status='refund_pending' THEN l.available_credits ELSE 0 END-change;
 IF change NOT BETWEEN 0 AND l.available_credits OR balance+adjustment<0 OR l.status='reconciliation_required'
 THEN RAISE EXCEPTION 'Insufficient original credits'; END IF;
 INSERT INTO private.order_losses VALUES(p_id,p_total,p_net,p_policy,removed,target,auth.uid(),trim(p_proof),clock_timestamp(),refunds,disputes);
 UPDATE public.credit_lots SET available_credits=available_credits-change,refundable_credits=0,
   status=CASE WHEN removed=original_credits THEN 'refunded' ELSE 'active' END,updated_at=now() WHERE id=l.id;
 UPDATE public.profiles SET credits=credits+adjustment,updated_at=now() WHERE id=p.user_id RETURNING credits INTO balance;
 INSERT INTO public.credit_ledger(user_id,lot_id,kind,delta,balance_after,reference_type,reference_id,idempotency_key)
 VALUES(p.user_id,l.id,CASE WHEN adjustment>0 THEN 'unfreeze' ELSE 'refund' END,adjustment,balance,'payment',p_id::text,
 'loss:'||p_id||':'||refunds||':'||disputes);
 INSERT INTO private.order_refunds(payment_id,accepted_at,previously_held,status,closed_by,closed_at,evidence,accepted_by)
 VALUES(p_id,now(),false,outcome,auth.uid(),now(),trim(p_proof),auth.uid())
 ON CONFLICT(payment_id) DO UPDATE SET status=outcome,closed_by=auth.uid(),closed_at=now(),evidence=trim(p_proof);
 UPDATE public.affiliate_provider_events SET resolved=true WHERE environment=p.environment AND provider_payment_id=p.provider_payment_id AND NOT resolved;
 IF target>c.reversed_minor THEN
  INSERT INTO public.affiliate_ledger(commission_id,partner_id,currency,delta_minor,kind,source_key,available_at)
  VALUES(c.id,c.partner_id,c.currency,c.reversed_minor-target,'refund','loss:'||p_id||':'||p_total,now());
 END IF;
 UPDATE public.affiliate_commissions SET reversed_minor=target,refunded_gross_minor=p_total,
 state=CASE WHEN r.previously_held OR (rule_snapshot->>'partner_status_at_payment'='suspended' AND hold_released_at IS NULL)
 THEN 'held' ELSE 'verified' END WHERE id=c.id;
 RETURN public.support_order_refund(p_id,'lookup','','')||jsonb_build_object('reversed_minor',target);
END $$;
REVOKE ALL ON FUNCTION public.reconcile_order_loss(uuid,bigint,bigint,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reconcile_order_loss(uuid,bigint,bigint,text,text) TO authenticated;

-- Exempt only reviewed overlap from the blanket hold. New unresolved events,
-- conflicts, bad timestamps and blocked payment facts still independently hold.
DO $$
DECLARE
 body text:=pg_get_functiondef('private.affiliate_payment_has_unresolved_events(uuid)'::regprocedure);
 anchor text:='WHERE p.id=p_payment_id)' ;
BEGIN
 IF array_length(string_to_array(body,anchor),1)<>2 THEN RAISE EXCEPTION 'Unexpected overlap predicate'; END IF;
 EXECUTE replace(body,anchor,'WHERE p.id=p_payment_id AND NOT EXISTS(
   SELECT FROM private.order_losses o WHERE o.payment_id=p.id AND o.refunds>0 AND o.disputes>0))');
END $$;

-- Legacy review has no fee choice or lot adjustment. Keep it for ordinary
-- full refunds and historical finance-only fixtures.
CREATE FUNCTION private.require_order_loss_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.refunded_gross_minor>OLD.refunded_gross_minor
   AND EXISTS(SELECT FROM public.credit_lots WHERE payment_id=NEW.payment_id)
   AND (NEW.refunded_gross_minor<NEW.gross_minor OR OLD.refunded_gross_minor>0
    OR EXISTS(SELECT FROM public.affiliate_provider_events e JOIN public.payment_logs p
     ON p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment
     WHERE p.id=NEW.payment_id AND e.event_type IN ('dispute.accepted','dispute.expired','dispute.lost')))
   AND NOT EXISTS(SELECT FROM private.order_losses WHERE payment_id=NEW.payment_id AND total=NEW.refunded_gross_minor)
 THEN RAISE EXCEPTION 'Order loss reconciliation required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER require_order_loss_review BEFORE UPDATE OF refunded_gross_minor ON public.affiliate_commissions
FOR EACH ROW EXECUTE FUNCTION private.require_order_loss_review();
