-- Only the trusted Edge Functions role may enter the private helper schema.
GRANT USAGE ON SCHEMA private TO service_role;
ALTER FUNCTION private.affiliate_payment_has_unresolved_events(uuid) VOLATILE;

-- Preserve the complete existing finance definition; add only the reverse overlap
-- guard. Abort if the expected function body changed instead of silently skipping.
DO $migration$
DECLARE definition text; anchor text:=$anchor$      IF v_event.event_type='refund.succeeded' THEN$anchor$;
BEGIN
 SELECT pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure) INTO definition;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected refund review anchor not found'; END IF;
 definition:=replace(definition,anchor,$guard$      IF v_event.event_type IN ('dispute.accepted','dispute.expired','dispute.lost') AND EXISTS(
        SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment
          AND e.provider_payment_id=v_event.provider_payment_id AND e.event_type='refund.succeeded'
      ) THEN RAISE EXCEPTION 'Refund and dispute overlap requires separate reconciliation'; END IF;
$guard$||anchor);
 EXECUTE definition;
END $migration$;

-- Legacy refund/dispute mixtures remain held even when earlier builds marked both
-- deliveries resolved. Their overlap cannot be inferred from a user-entered total.
CREATE OR REPLACE FUNCTION private.affiliate_payment_has_unresolved_events(p_payment_id uuid) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.payment_logs p JOIN public.affiliate_provider_events e
   ON e.environment=p.environment AND (e.provider_payment_id=p.provider_payment_id OR p.provider_payment_id=ANY(e.conflict_payment_ids))
   WHERE p.id=p_payment_id AND (e.fact_conflict OR (NOT e.resolved AND e.event_type<>'refund.failed')))
 OR EXISTS(SELECT 1 FROM public.payment_logs p
   JOIN public.affiliate_provider_events r ON r.environment=p.environment AND r.provider_payment_id=p.provider_payment_id AND r.event_type='refund.succeeded'
   JOIN public.affiliate_provider_events d ON d.environment=p.environment AND d.provider_payment_id=p.provider_payment_id AND d.event_type IN ('dispute.accepted','dispute.expired','dispute.lost')
   WHERE p.id=p_payment_id)
$$;
UPDATE public.affiliate_commissions ac SET state='held' WHERE private.affiliate_payment_has_unresolved_events(ac.payment_id);
UPDATE public.affiliate_batches b SET status='unknown' WHERE b.status IN ('draft','approved','submitted') AND EXISTS(
 SELECT 1 FROM public.affiliate_ledger l JOIN public.affiliate_commissions ac ON ac.id=l.commission_id WHERE l.batch_id=b.id AND ac.state='held'
);
