-- Occurrence time comes from the verified provider payload, never receipt time.
ALTER TABLE public.affiliate_provider_events ADD COLUMN occurred_at timestamptz;
ALTER TABLE private.affiliate_provider_event_conflicts ADD COLUMN occurred_at timestamptz;
CREATE INDEX affiliate_dispute_resource_lookup ON public.affiliate_provider_events(environment,provider_event_id) WHERE event_type LIKE 'dispute.%';

CREATE FUNCTION public.record_affiliate_provider_event_v2(p_environment text,p_webhook_id text,p_event_type text,p_provider_payment_id text,p_provider_event_id text,p_amount_minor bigint,p_currency text,p_occurred_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE existing_event public.affiliate_provider_events%ROWTYPE; v_event_id uuid; v_conflict boolean:=false; v_resolved boolean:=false; v_payment_ids text[]; v_commission public.affiliate_commissions%ROWTYPE;
BEGIN
  IF p_environment IS NULL OR p_environment NOT IN ('test_mode','live_mode') OR length(coalesce(p_webhook_id,''))=0 OR length(coalesce(p_provider_payment_id,''))=0 THEN RAISE EXCEPTION 'Invalid event'; END IF;
  IF p_event_type IS NULL OR p_event_type NOT IN ('refund.succeeded','refund.failed','dispute.opened','dispute.challenged','dispute.accepted','dispute.cancelled','dispute.expired','dispute.won','dispute.lost') THEN RAISE EXCEPTION 'Unsupported event'; END IF;
  -- Deliberately serialize provider recording and review at this small launch scale.
  -- Take this before any event/commission row locks, including exact replays.
  PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
  SELECT * INTO existing_event FROM public.affiliate_provider_events WHERE environment=p_environment AND webhook_id=p_webhook_id FOR UPDATE;
  IF FOUND THEN
    IF (existing_event.event_type,existing_event.provider_payment_id,existing_event.provider_event_id,existing_event.amount_minor,existing_event.currency,existing_event.occurred_at)
      IS NOT DISTINCT FROM (p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency),p_occurred_at) THEN
      RETURN jsonb_build_object('duplicate',true,'requires_review',NOT existing_event.resolved);
    END IF;
    -- The original delivery remains immutable; persist the contradictory normalized delivery.
    INSERT INTO private.affiliate_provider_event_conflicts(environment,webhook_id,original_event_id,event_type,provider_payment_id,provider_event_id,amount_minor,currency,occurred_at)
    VALUES(p_environment,p_webhook_id,existing_event.id,p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency),p_occurred_at);
    UPDATE public.affiliate_provider_events SET fact_conflict=true,resolved=false,conflict_payment_ids=array_append(conflict_payment_ids,p_provider_payment_id) WHERE id=existing_event.id;
    v_conflict:=true;
    v_payment_ids:=ARRAY[existing_event.provider_payment_id,p_provider_payment_id];
    IF p_event_type LIKE 'dispute.%' OR existing_event.event_type LIKE 'dispute.%' THEN
      UPDATE public.affiliate_provider_events SET fact_conflict=true,resolved=false WHERE environment=p_environment AND event_type LIKE 'dispute.%' AND provider_event_id IN (p_provider_event_id,existing_event.provider_event_id);
      SELECT array_agg(DISTINCT id) INTO v_payment_ids FROM (
        SELECT unnest(v_payment_ids) AS id UNION ALL SELECT e.provider_payment_id FROM public.affiliate_provider_events e
        WHERE e.environment=p_environment AND e.event_type LIKE 'dispute.%' AND e.provider_event_id IN (p_provider_event_id,existing_event.provider_event_id)
      ) affected;
    END IF;
  ELSE
    IF p_provider_event_id IS NOT NULL THEN
      IF p_event_type LIKE 'dispute.%' THEN
        SELECT EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=p_environment AND e.event_type LIKE 'dispute.%' AND e.provider_event_id=p_provider_event_id
          AND ((e.provider_payment_id,e.amount_minor,e.currency) IS DISTINCT FROM (p_provider_payment_id,p_amount_minor,upper(p_currency))
            OR (p_event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost') AND e.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost') AND e.event_type<>p_event_type))) INTO v_conflict;
        -- Never invent occurrence time from receipt time. Only complete older facts
        -- can inherit the disposition of an already reviewed terminal event.
        SELECT p_occurred_at IS NOT NULL AND p_amount_minor>0 AND upper(p_currency) ~ '^[A-Z]{3}$' AND nullif(trim(p_provider_event_id),'') IS NOT NULL AND EXISTS(
          SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=p_environment AND e.provider_event_id=p_provider_event_id
            AND e.provider_payment_id=p_provider_payment_id AND e.resolved AND NOT e.fact_conflict AND e.occurred_at IS NOT NULL
            AND e.amount_minor=p_amount_minor AND e.currency=upper(p_currency) AND p_occurred_at<=e.occurred_at
            AND e.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost')
            AND (p_event_type IN ('dispute.opened','dispute.challenged') OR p_event_type=e.event_type)
            AND EXISTS(SELECT 1 FROM public.payment_logs p JOIN public.affiliate_commissions ac ON ac.payment_id=p.id WHERE p.environment=p_environment AND p.provider_payment_id=p_provider_payment_id AND ac.paid_at<=p_occurred_at)
        ) INTO v_resolved;
      ELSE
        SELECT EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=p_environment AND e.event_type=p_event_type AND e.provider_event_id=p_provider_event_id
          AND (e.provider_payment_id,e.amount_minor,e.currency) IS DISTINCT FROM (p_provider_payment_id,p_amount_minor,upper(p_currency))) INTO v_conflict;
        SELECT coalesce(bool_or(e.resolved AND NOT e.fact_conflict),false) INTO v_resolved FROM public.affiliate_provider_events e
          WHERE e.environment=p_environment AND e.event_type=p_event_type AND e.provider_event_id=p_provider_event_id
          AND (e.provider_payment_id,e.amount_minor,e.currency) IS NOT DISTINCT FROM (p_provider_payment_id,p_amount_minor,upper(p_currency));
      END IF;
    END IF;
    v_resolved:=coalesce(v_resolved,false);
    INSERT INTO public.affiliate_provider_events(environment,webhook_id,event_type,provider_payment_id,provider_event_id,amount_minor,currency,fact_conflict,resolved,occurred_at)
    VALUES(p_environment,p_webhook_id,p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency),v_conflict,coalesce(v_resolved,false) AND NOT v_conflict,p_occurred_at) RETURNING id INTO v_event_id;
    IF v_conflict THEN
      UPDATE public.affiliate_provider_events SET fact_conflict=true,resolved=false WHERE environment=p_environment AND (event_type=p_event_type OR (p_event_type LIKE 'dispute.%' AND event_type LIKE 'dispute.%')) AND provider_event_id=p_provider_event_id;
      SELECT array_agg(DISTINCT e.provider_payment_id) INTO v_payment_ids FROM public.affiliate_provider_events e WHERE e.environment=p_environment AND (e.event_type=p_event_type OR (p_event_type LIKE 'dispute.%' AND e.event_type LIKE 'dispute.%')) AND e.provider_event_id=p_provider_event_id;
    ELSE v_payment_ids:=ARRAY[p_provider_payment_id]; END IF;
  END IF;
  IF v_conflict OR (p_event_type<>'refund.failed' AND NOT coalesce(v_resolved,false)) THEN
    FOR v_commission IN SELECT ac.* FROM public.affiliate_commissions ac JOIN public.payment_logs p ON p.id=ac.payment_id
      WHERE p.provider='dodo' AND p.environment=p_environment AND p.provider_payment_id=ANY(v_payment_ids) ORDER BY ac.id FOR UPDATE OF ac LOOP
      PERFORM 1 FROM public.affiliate_partners WHERE id=v_commission.partner_id FOR UPDATE;
      UPDATE public.affiliate_commissions SET state='held' WHERE id=v_commission.id;
      UPDATE public.affiliate_batches b SET status='unknown' WHERE b.id IN (SELECT batch_id FROM public.affiliate_ledger WHERE commission_id=v_commission.id) AND b.status IN ('draft','approved','submitted');
    END LOOP;
  END IF;
  RETURN jsonb_build_object('recorded',true,'conflict',v_conflict,'requires_review',NOT v_resolved OR v_conflict);
END $$;


REVOKE ALL ON FUNCTION public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.record_affiliate_provider_event(p_environment text,p_webhook_id text,p_event_type text,p_provider_payment_id text,p_provider_event_id text DEFAULT NULL,p_amount_minor bigint DEFAULT NULL,p_currency text DEFAULT NULL) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
 SELECT public.record_affiliate_provider_event_v2(p_environment,p_webhook_id,p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,p_currency,NULL)
$$;

DO $migration$
DECLARE definition text; anchor text; replacement text;
BEGIN
 SELECT pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure) INTO definition;
 anchor:=$anchor$    IF v_event.resolved THEN RETURN jsonb_build_object('already_reviewed',true); END IF;$anchor$;
 replacement:=$guard$    IF v_event.event_type LIKE 'dispute.%' THEN
      IF nullif(trim(v_event.provider_event_id),'') IS NULL OR v_event.amount_minor IS NULL OR v_event.amount_minor<=0 OR v_event.amount_minor>c.gross_minor OR v_event.currency IS DISTINCT FROM c.currency OR v_event.occurred_at IS NULL OR v_event.occurred_at<c.paid_at OR v_event.occurred_at>now()+interval '5 minutes' THEN
        RAISE EXCEPTION 'Complete timed dispute facts are required; reconciliation must remain held';
      END IF;
      IF EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment AND e.event_type LIKE 'dispute.%' AND e.provider_event_id=v_event.provider_event_id
        AND ((e.provider_payment_id,e.amount_minor,e.currency) IS DISTINCT FROM (v_event.provider_payment_id,v_event.amount_minor,v_event.currency) OR e.fact_conflict)) THEN
        RAISE EXCEPTION 'Dispute resource facts conflict';
      END IF;
      IF EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment AND e.provider_event_id=v_event.provider_event_id
        AND e.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost')
        GROUP BY e.provider_event_id HAVING count(DISTINCT e.event_type)>1) THEN RAISE EXCEPTION 'Contradictory dispute terminal facts'; END IF;
      IF v_event.event_type IN ('dispute.accepted','dispute.expired','dispute.lost') THEN
        IF (SELECT count(DISTINCT e.provider_event_id) FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment AND e.provider_payment_id=v_event.provider_payment_id AND e.event_type IN ('dispute.accepted','dispute.expired','dispute.lost'))>1 THEN
          RAISE EXCEPTION 'Multiple loss disputes require separate reconciliation';
        END IF;
        IF (p_payload->>'cumulative_refunded_gross_minor')::bigint IS DISTINCT FROM v_event.amount_minor THEN
          RAISE EXCEPTION 'Cumulative loss must equal verified provider dispute amount';
        END IF;
      END IF;
    END IF;
$guard$||anchor;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected dispute review anchor not found'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=$anchor$    UPDATE public.affiliate_provider_events SET resolved=true WHERE id=v_event.id OR (v_event.provider_event_id IS NOT NULL AND provider_event_id=v_event.provider_event_id AND environment=v_event.environment AND event_type LIKE 'dispute.%' AND v_event.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost'));$anchor$;
 replacement:=$guard$    IF v_event.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost') THEN
      UPDATE public.affiliate_provider_events e SET resolved=true WHERE e.environment=v_event.environment AND e.provider_payment_id=v_event.provider_payment_id AND e.provider_event_id=v_event.provider_event_id
        AND e.event_type LIKE 'dispute.%' AND e.occurred_at IS NOT NULL AND e.occurred_at<=v_event.occurred_at AND e.occurred_at>=c.paid_at AND NOT e.fact_conflict;
    ELSE UPDATE public.affiliate_provider_events SET resolved=true WHERE id=v_event.id; END IF;$guard$;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected dispute resolution anchor not found'; END IF;
 definition:=replace(definition,anchor,replacement);
 EXECUTE definition;
END $migration$;

CREATE OR REPLACE FUNCTION private.affiliate_payment_has_unresolved_events(p_payment_id uuid) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.payment_logs p JOIN public.affiliate_provider_events e
   ON e.environment=p.environment AND (e.provider_payment_id=p.provider_payment_id OR p.provider_payment_id=ANY(e.conflict_payment_ids))
   WHERE p.id=p_payment_id AND (e.fact_conflict OR (NOT e.resolved AND e.event_type<>'refund.failed')))
 OR EXISTS(SELECT 1 FROM public.payment_logs p
   JOIN public.affiliate_provider_events r ON r.environment=p.environment AND r.provider_payment_id=p.provider_payment_id AND r.event_type='refund.succeeded'
   JOIN public.affiliate_provider_events d ON d.environment=p.environment AND d.provider_payment_id=p.provider_payment_id AND d.event_type IN ('dispute.accepted','dispute.expired','dispute.lost')
   WHERE p.id=p_payment_id)
 OR EXISTS(SELECT 1 FROM public.payment_logs p JOIN public.affiliate_provider_events e ON e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id
   WHERE p.id=p_payment_id AND e.event_type LIKE 'dispute.%' AND (nullif(trim(e.provider_event_id),'') IS NULL OR e.amount_minor IS NULL OR e.amount_minor<=0 OR e.amount_minor>(SELECT ac.gross_minor FROM public.affiliate_commissions ac WHERE ac.payment_id=p.id) OR e.currency IS DISTINCT FROM coalesce(p.provider_currency,p.currency) OR e.occurred_at IS NULL OR e.occurred_at<coalesce((SELECT ac.paid_at FROM public.affiliate_commissions ac WHERE ac.payment_id=p.id),coalesce(p.credited_at,p.created_at)) OR e.occurred_at>now()+interval '5 minutes'))
 OR EXISTS(SELECT 1 FROM public.payment_logs p JOIN public.affiliate_provider_events e ON e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id
   WHERE p.id=p_payment_id AND e.event_type IN ('dispute.accepted','dispute.expired','dispute.lost') GROUP BY p.id HAVING count(DISTINCT e.provider_event_id)>1)
$$;

-- No timestamps are backfilled for historical deliveries. Reopen uncertain facts;
-- earned/reversed amounts and all ledger history remain untouched.
UPDATE public.affiliate_commissions ac SET state='held' WHERE private.affiliate_payment_has_unresolved_events(ac.payment_id);
UPDATE public.affiliate_batches b SET status='unknown' WHERE b.status IN ('draft','approved','submitted') AND EXISTS(
 SELECT 1 FROM public.affiliate_ledger l JOIN public.affiliate_commissions ac ON ac.id=l.commission_id WHERE l.batch_id=b.id AND ac.state='held'
);
