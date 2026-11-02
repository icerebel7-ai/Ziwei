-- Preserve each signed delivery and refuse reconciliation against incomplete/conflicting facts.
ALTER TABLE public.affiliate_provider_events ADD COLUMN fact_conflict boolean NOT NULL DEFAULT false,
  ADD COLUMN conflict_payment_ids text[] NOT NULL DEFAULT '{}';
DROP INDEX public.affiliate_provider_resource_event;
CREATE INDEX affiliate_provider_payment_lookup ON public.affiliate_provider_events(environment,provider_payment_id,event_type);
CREATE INDEX affiliate_provider_resource_lookup ON public.affiliate_provider_events(environment,event_type,provider_event_id) WHERE provider_event_id IS NOT NULL;

CREATE TABLE private.affiliate_provider_event_conflicts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 environment text NOT NULL,
 webhook_id text NOT NULL,
 original_event_id uuid NOT NULL REFERENCES public.affiliate_provider_events(id) ON DELETE RESTRICT,
 event_type text NOT NULL,
 provider_payment_id text NOT NULL,
 provider_event_id text,
 amount_minor bigint,
 currency text,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.affiliate_provider_event_conflicts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_provider_event_conflicts FROM PUBLIC,anon,authenticated;
GRANT ALL ON private.affiliate_provider_event_conflicts TO service_role;
GRANT USAGE,SELECT ON SEQUENCE private.affiliate_provider_event_conflicts_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.record_affiliate_provider_event(p_environment text,p_webhook_id text,p_event_type text,p_provider_payment_id text,p_provider_event_id text DEFAULT NULL,p_amount_minor bigint DEFAULT NULL,p_currency text DEFAULT NULL) RETURNS jsonb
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
    IF (existing_event.event_type,existing_event.provider_payment_id,existing_event.provider_event_id,existing_event.amount_minor,existing_event.currency)
      IS NOT DISTINCT FROM (p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency)) THEN
      RETURN jsonb_build_object('duplicate',true,'requires_review',NOT existing_event.resolved);
    END IF;
    -- The original delivery remains immutable; persist the contradictory normalized delivery.
    INSERT INTO private.affiliate_provider_event_conflicts(environment,webhook_id,original_event_id,event_type,provider_payment_id,provider_event_id,amount_minor,currency)
    VALUES(p_environment,p_webhook_id,existing_event.id,p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency));
    UPDATE public.affiliate_provider_events SET fact_conflict=true,resolved=false,conflict_payment_ids=array_append(conflict_payment_ids,p_provider_payment_id) WHERE id=existing_event.id;
    v_conflict:=true;
    v_payment_ids:=ARRAY[existing_event.provider_payment_id,p_provider_payment_id];
  ELSE
    IF p_provider_event_id IS NOT NULL THEN
      SELECT EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=p_environment AND e.event_type=p_event_type AND e.provider_event_id=p_provider_event_id
        AND (e.provider_payment_id,e.amount_minor,e.currency) IS DISTINCT FROM (p_provider_payment_id,p_amount_minor,upper(p_currency))) INTO v_conflict;
      SELECT coalesce(bool_or(e.resolved AND NOT e.fact_conflict),false) INTO v_resolved FROM public.affiliate_provider_events e
        WHERE e.environment=p_environment AND e.event_type=p_event_type AND e.provider_event_id=p_provider_event_id
        AND (e.provider_payment_id,e.amount_minor,e.currency) IS NOT DISTINCT FROM (p_provider_payment_id,p_amount_minor,upper(p_currency));
    END IF;
    INSERT INTO public.affiliate_provider_events(environment,webhook_id,event_type,provider_payment_id,provider_event_id,amount_minor,currency,fact_conflict,resolved)
    VALUES(p_environment,p_webhook_id,p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency),v_conflict,v_resolved AND NOT v_conflict) RETURNING id INTO v_event_id;
    IF v_conflict THEN
      UPDATE public.affiliate_provider_events SET fact_conflict=true,resolved=false WHERE environment=p_environment AND event_type=p_event_type AND provider_event_id=p_provider_event_id;
      SELECT array_agg(DISTINCT e.provider_payment_id) INTO v_payment_ids FROM public.affiliate_provider_events e WHERE e.environment=p_environment AND e.event_type=p_event_type AND e.provider_event_id=p_provider_event_id;
    ELSE v_payment_ids:=ARRAY[p_provider_payment_id]; END IF;
  END IF;
  IF v_conflict OR (p_event_type<>'refund.failed' AND NOT v_resolved) THEN
    FOR v_commission IN SELECT ac.* FROM public.affiliate_commissions ac JOIN public.payment_logs p ON p.id=ac.payment_id
      WHERE p.provider='dodo' AND p.environment=p_environment AND p.provider_payment_id=ANY(v_payment_ids) ORDER BY ac.id FOR UPDATE OF ac LOOP
      PERFORM 1 FROM public.affiliate_partners WHERE id=v_commission.partner_id FOR UPDATE;
      UPDATE public.affiliate_commissions SET state='held' WHERE id=v_commission.id;
      UPDATE public.affiliate_batches b SET status='unknown' WHERE b.id IN (SELECT batch_id FROM public.affiliate_ledger WHERE commission_id=v_commission.id) AND b.status IN ('draft','approved','submitted');
    END LOOP;
  END IF;
  RETURN jsonb_build_object('recorded',true,'conflict',v_conflict,'requires_review',NOT v_resolved OR v_conflict);
END $$;

-- A contradictory webhook may name another payment; both remain blocked even if
-- the second payment has not fulfilled yet. Conflict flags cannot be cleared by review.
CREATE FUNCTION private.affiliate_payment_has_unresolved_events(p_payment_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.payment_logs p JOIN public.affiliate_provider_events e
   ON e.environment=p.environment AND (e.provider_payment_id=p.provider_payment_id OR p.provider_payment_id=ANY(e.conflict_payment_ids))
   WHERE p.id=p_payment_id AND (e.fact_conflict OR (NOT e.resolved AND e.event_type<>'refund.failed')))
$$;
REVOKE ALL ON FUNCTION private.affiliate_payment_has_unresolved_events(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_payment_has_unresolved_events(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.affiliate_finance(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE admin boolean; partner uuid; c public.affiliate_commissions%ROWTYPE; b public.affiliate_batches%ROWTYPE; v_partner uuid; gross bigint; tax bigint; fee bigint; fx bigint; net bigint; rate integer; amount bigint; v_currency text; v_evidence text; result jsonb; rule_mode text; v_months integer; next_status text; v_event public.affiliate_provider_events%ROWTYPE; refund_total bigint; provider_refund_total numeric; target_reversed bigint; delta bigint;
BEGIN
  SELECT role='admin' INTO admin FROM public.profiles WHERE id=p_actor_id;
  IF admin IS NULL THEN RAISE EXCEPTION 'Unauthorized' USING ERRCODE='42501'; END IF;
  SELECT id INTO partner FROM public.affiliate_partners WHERE user_id=p_actor_id;
  IF p_action='partner_overview' AND partner IS NULL THEN RAISE EXCEPTION 'Partner access required' USING ERRCODE='42501'; END IF;
  IF p_action<>'partner_overview' AND NOT admin THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
  IF p_action='save_rules' THEN
    rate:=(p_payload->>'first_bps')::integer; amount:=(p_payload->>'repeat_bps')::integer; rule_mode:=p_payload->>'mode'; v_months:=(p_payload->>'months')::integer; v_partner:=nullif(p_payload->>'partner_id','')::uuid;
    INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,months,created_by) VALUES(v_partner,rate,amount,rule_mode,v_months,p_actor_id);
  ELSIF p_action='save_settings' THEN
    IF jsonb_typeof(p_payload->'feePolicy')<>'object' THEN RAISE EXCEPTION 'feePolicy must be an object'; END IF;
    UPDATE public.affiliate_finance_settings SET fee_policy=p_payload->'feePolicy',updated_at=now();
  ELSIF p_action='sync_payments' THEN
    PERFORM public.capture_affiliate_commission(p.id) FROM public.payment_logs p WHERE p.status='completed' AND p.fulfillment_status='fulfilled' AND NOT EXISTS(SELECT 1 FROM public.affiliate_commissions existing_commission WHERE existing_commission.payment_id=p.id);
  ELSIF p_action='release_hold' THEN
    SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=(p_payload->>'payment_id')::uuid FOR UPDATE;
    IF NOT FOUND OR c.environment<>'test_mode' OR c.currency<>'USD' OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Only explicit USD test hold review is enabled'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id AND status='active' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Partner must be active before releasing a suspension hold'; END IF;
    IF c.rule_snapshot->>'partner_status_at_payment' IS DISTINCT FROM 'suspended' THEN RAISE EXCEPTION 'This is not a suspension hold'; END IF;
    v_evidence:=trim(p_payload->>'evidence');
    IF v_evidence IS NULL OR length(v_evidence)<3 THEN RAISE EXCEPTION 'Hold review evidence required'; END IF;
    IF private.affiliate_payment_has_unresolved_events(c.payment_id) THEN RAISE EXCEPTION 'Resolve provider events before releasing a suspension hold'; END IF;
    UPDATE public.affiliate_commissions SET hold_released_at=coalesce(hold_released_at,clock_timestamp()),hold_release_evidence=coalesce(hold_release_evidence,v_evidence),state=CASE WHEN net_minor IS NULL THEN 'pending_net' ELSE 'verified' END WHERE id=c.id;
  ELSIF p_action='verify_net' THEN
    SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=(p_payload->>'payment_id')::uuid FOR UPDATE;
    IF NOT FOUND OR c.environment<>'test_mode' OR c.currency<>'USD' OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Only explicit test simulation net verification is enabled'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
    IF c.rule_snapshot->>'partner_status_at_payment'='suspended' AND c.hold_released_at IS NULL THEN RAISE EXCEPTION 'Suspension hold requires explicit review'; END IF;
    IF c.net_minor IS NOT NULL THEN RAISE EXCEPTION 'Verified entries are immutable; use a reviewed adjustment'; END IF;
    v_evidence:=trim(p_payload->>'evidence'); v_currency:=upper(p_payload->>'currency');
    gross:=(p_payload->>'gross_minor')::bigint; tax:=(p_payload->>'tax_minor')::bigint; fee:=(p_payload->>'payment_fee_minor')::bigint; fx:=(p_payload->>'fx_fee_minor')::bigint;
    IF v_evidence IS NULL OR length(v_evidence)<3 OR v_currency IS DISTINCT FROM c.currency OR gross IS NULL OR tax IS NULL OR fee IS NULL OR fx IS NULL OR least(gross,tax,fee,fx)<0 OR gross<>c.gross_minor OR greatest(gross,tax,fee,fx)>9007199254740991 THEN RAISE EXCEPTION 'Supply matching minor amounts, currency and evidence'; END IF;
    net:=gross-tax-fee-fx; IF net<0 THEN RAISE EXCEPTION 'Fees exceed gross'; END IF;
    rate:=(c.rule_snapshot->>'rate_bps')::integer;
    amount:=round(net::numeric*rate/10000)::bigint;
    UPDATE public.affiliate_commissions SET net_minor=net,tax_minor=tax,payment_fee_minor=fee,fx_fee_minor=fx,commission_minor=amount,state=CASE WHEN private.affiliate_payment_has_unresolved_events(c.payment_id) THEN 'held' ELSE 'verified' END,evidence=v_evidence,simulation=true WHERE id=c.id;
    INSERT INTO public.affiliate_ledger(commission_id,partner_id,currency,delta_minor,kind,source_key,available_at) VALUES(c.id,c.partner_id,c.currency,amount,'commission','commission:'||c.id::text,c.mature_at);
  ELSIF p_action='review_event' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
    SELECT * INTO v_event FROM public.affiliate_provider_events WHERE id=(p_payload->>'event_id')::uuid FOR UPDATE;
    IF NOT FOUND OR v_event.environment<>'test_mode' OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Only test event review is enabled'; END IF;
    v_evidence:=trim(p_payload->>'evidence'); IF v_evidence IS NULL OR length(v_evidence)<3 THEN RAISE EXCEPTION 'Evidence required'; END IF;
    SELECT ac.* INTO c FROM public.affiliate_commissions ac JOIN public.payment_logs p ON p.id=ac.payment_id WHERE p.provider_payment_id=v_event.provider_payment_id AND p.environment=v_event.environment FOR UPDATE OF ac;
    IF NOT FOUND THEN RAISE EXCEPTION 'Payment commission not found'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
    IF v_event.fact_conflict THEN RAISE EXCEPTION 'Provider facts conflict; reconciliation must remain held'; END IF;
    IF EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment AND (e.provider_payment_id=v_event.provider_payment_id OR v_event.provider_payment_id=ANY(e.conflict_payment_ids)) AND e.fact_conflict) THEN RAISE EXCEPTION 'Provider facts conflict; reconciliation must remain held'; END IF;
    IF v_event.resolved THEN RETURN jsonb_build_object('already_reviewed',true); END IF;
    IF v_event.event_type IN ('refund.succeeded','dispute.accepted','dispute.expired','dispute.lost') THEN
      IF c.commission_minor IS NULL THEN RAISE EXCEPTION 'Original net must be verified before a reversal'; END IF;
      refund_total:=(p_payload->>'cumulative_refunded_gross_minor')::bigint;
      IF refund_total IS NULL OR refund_total<0 OR refund_total>c.gross_minor THEN RAISE EXCEPTION 'Invalid cumulative refund'; END IF;
      IF v_event.event_type='refund.succeeded' THEN
        IF EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment AND e.provider_payment_id=v_event.provider_payment_id AND e.event_type='refund.succeeded'
          AND (nullif(trim(e.provider_event_id),'') IS NULL OR e.amount_minor IS NULL OR e.amount_minor<=0 OR e.currency IS DISTINCT FROM c.currency OR e.fact_conflict)) THEN
          RAISE EXCEPTION 'Incomplete refund facts; reconciliation must remain held';
        END IF;
        IF EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=v_event.environment AND e.provider_payment_id=v_event.provider_payment_id
          AND e.event_type LIKE 'dispute.%' AND (NOT e.resolved OR e.event_type IN ('dispute.accepted','dispute.expired','dispute.lost'))) THEN
          RAISE EXCEPTION 'Refund and dispute overlap requires separate reconciliation';
        END IF;
        SELECT sum(r.amount_minor) INTO provider_refund_total FROM (
          SELECT e.provider_event_id,max(e.amount_minor) AS amount_minor FROM public.affiliate_provider_events e
          WHERE e.environment=v_event.environment AND e.provider_payment_id=v_event.provider_payment_id AND e.event_type='refund.succeeded'
          GROUP BY e.provider_event_id
        ) r;
        IF provider_refund_total IS NULL OR provider_refund_total>c.gross_minor OR refund_total::numeric<>provider_refund_total THEN
          RAISE EXCEPTION 'Cumulative refund must equal verified provider refund facts';
        END IF;
      END IF;
      target_reversed:=CASE WHEN c.gross_minor=0 THEN 0 ELSE round(c.commission_minor::numeric*refund_total/c.gross_minor)::bigint END;
      IF target_reversed<c.reversed_minor THEN RAISE EXCEPTION 'Reversal cannot shrink'; END IF;
      delta:=target_reversed-c.reversed_minor;
      IF delta>0 THEN INSERT INTO public.affiliate_ledger(commission_id,partner_id,currency,delta_minor,kind,source_key,available_at) VALUES(c.id,c.partner_id,c.currency,-delta,'refund','event:'||v_event.id::text,now()); END IF;
      UPDATE public.affiliate_commissions SET reversed_minor=target_reversed,refunded_gross_minor=refund_total WHERE id=c.id;
    ELSIF v_event.event_type NOT IN ('refund.failed','dispute.cancelled','dispute.won') THEN RAISE EXCEPTION 'Open disputes must stay held'; END IF;
    UPDATE public.affiliate_provider_events SET resolved=true WHERE id=v_event.id OR (v_event.provider_event_id IS NOT NULL AND provider_event_id=v_event.provider_event_id AND environment=v_event.environment AND event_type LIKE 'dispute.%' AND v_event.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost'));
    UPDATE public.affiliate_commissions SET state=CASE WHEN rule_snapshot->>'partner_status_at_payment'='suspended' AND hold_released_at IS NULL THEN 'held' WHEN private.affiliate_payment_has_unresolved_events(c.payment_id) THEN 'held' WHEN net_minor IS NULL THEN 'pending_net' ELSE 'verified' END WHERE id=c.id;
  ELSIF p_action='create_batch' THEN
    v_partner:=(p_payload->>'partner_id')::uuid; v_currency:=upper(p_payload->>'currency');
    IF p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb OR v_currency IS DISTINCT FROM 'USD' THEN RAISE EXCEPTION 'Only explicit USD simulated batches are enabled'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=v_partner FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Partner not found'; END IF;
    IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE partner_id=v_partner AND state='held') THEN RAISE EXCEPTION 'Resolve held partner commissions before batching'; END IF;
    IF EXISTS(SELECT 1 FROM public.affiliate_batches WHERE partner_id=v_partner AND currency=v_currency AND status IN ('draft','approved','submitted','unknown')) THEN RAISE EXCEPTION 'An open batch already exists'; END IF;
    SELECT coalesce(sum(l.delta_minor),0) INTO amount FROM public.affiliate_ledger l JOIN public.affiliate_commissions ac ON ac.id=l.commission_id WHERE l.partner_id=v_partner AND l.currency=v_currency AND l.batch_id IS NULL AND l.available_at<=now() AND ac.state='verified' AND ac.environment='test_mode' AND ac.simulation;
    IF amount<=0 OR amount<coalesce((p_payload->>'min_amount')::bigint,0) THEN RAISE EXCEPTION 'No eligible amount or below threshold'; END IF;
    INSERT INTO public.affiliate_batches(partner_id,currency,amount_minor,created_by) VALUES(v_partner,v_currency,amount,p_actor_id) RETURNING * INTO b;
    UPDATE public.affiliate_ledger l SET batch_id=b.id FROM public.affiliate_commissions ac WHERE ac.id=l.commission_id AND l.partner_id=v_partner AND l.currency=v_currency AND l.batch_id IS NULL AND l.available_at<=now() AND ac.state='verified' AND ac.environment='test_mode' AND ac.simulation;
    INSERT INTO public.affiliate_batch_items(batch_id,ledger_id) SELECT b.id,l.id FROM public.affiliate_ledger l WHERE l.batch_id=b.id;
  ELSIF p_action='batch_status' THEN
    SELECT * INTO b FROM public.affiliate_batches WHERE id=(p_payload->>'batch_id')::uuid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
    next_status:=p_payload->>'status';
    IF NOT ((b.status='draft' AND next_status IN ('approved','failed')) OR (b.status='approved' AND next_status IN ('submitted','failed')) OR (b.status='submitted' AND next_status IN ('unknown','paid_simulated','failed')) OR (b.status='unknown' AND next_status IN ('paid_simulated','failed'))) THEN RAISE EXCEPTION 'Invalid batch transition'; END IF;
    IF next_status='failed' AND b.status IN ('submitted','unknown') AND length(coalesce(trim(p_payload->>'receipt_reference'),''))<3 THEN RAISE EXCEPTION 'Confirmed failure evidence required before releasing a submitted batch'; END IF;
    IF next_status='failed' THEN v_evidence:=trim(p_payload->>'receipt_reference'); END IF;
    IF next_status='paid_simulated' THEN
      v_evidence:=trim(p_payload->>'receipt_reference'); IF v_evidence IS NULL OR length(v_evidence)<3 THEN RAISE EXCEPTION 'Receipt reference required'; END IF;
      IF EXISTS(SELECT 1 FROM public.affiliate_ledger l JOIN public.affiliate_commissions ac ON ac.id=l.commission_id WHERE l.batch_id=b.id AND ac.state='held') THEN RAISE EXCEPTION 'Batch has held commissions'; END IF;
    END IF;
    UPDATE public.affiliate_batches SET status=next_status,receipt_reference=coalesce(v_evidence,receipt_reference) WHERE id=b.id;
    IF next_status='failed' THEN UPDATE public.affiliate_ledger SET batch_id=NULL WHERE batch_id=b.id; END IF;
  ELSIF p_action NOT IN ('admin_overview','partner_overview') THEN RAISE EXCEPTION 'Unknown action'; END IF;
  IF p_action NOT IN ('admin_overview','partner_overview') THEN INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,p_action,p_payload-'evidence'); END IF;
  result:=jsonb_build_object(
    'settings',jsonb_build_object('payoutsEnabled',false,'feePolicy',(SELECT fee_policy FROM public.affiliate_finance_settings WHERE id),'policyStatus','unconfirmed','simulationOnly',true),
    'rules',coalesce((SELECT jsonb_agg(to_jsonb(r)-'created_by') FROM public.affiliate_rules r WHERE p_action<>'partner_overview' OR r.partner_id=partner OR r.partner_id IS NULL),'[]'::jsonb),
    'commissions',coalesce((SELECT jsonb_agg(CASE WHEN p_action='partner_overview' THEN to_jsonb(ac)-'evidence'-'hold_release_evidence' ELSE to_jsonb(ac) END) FROM public.affiliate_commissions ac WHERE p_action<>'partner_overview' OR ac.partner_id=partner),'[]'::jsonb),
    'batches',coalesce((SELECT jsonb_agg(to_jsonb(ab)-'created_by') FROM public.affiliate_batches ab WHERE p_action<>'partner_overview' OR ab.partner_id=partner),'[]'::jsonb),
    'events',CASE WHEN admin AND p_action<>'partner_overview' THEN coalesce((SELECT jsonb_agg(to_jsonb(e)) FROM public.affiliate_provider_events e),'[]'::jsonb) ELSE '[]'::jsonb END,
    'summary',coalesce((SELECT jsonb_agg(s) FROM (SELECT ac.currency,coalesce(sum(ac.gross_minor),0) AS gross_minor,coalesce(sum(ac.net_minor),0) AS net_minor,coalesce((SELECT sum(dl.delta_minor) FROM public.affiliate_ledger dl LEFT JOIN public.affiliate_batches db ON db.id=dl.batch_id WHERE dl.currency=ac.currency AND db.status IS DISTINCT FROM 'paid_simulated' AND (p_action<>'partner_overview' OR dl.partner_id=partner)),0) AS commission_due_minor,CASE WHEN bool_or(ac.refunded_gross_minor>0 OR ac.state='held') THEN NULL ELSE sum(ac.net_minor-ac.commission_minor) END AS company_before_aggregate_minor,NULL::bigint AS final_company_minor,coalesce(sum(ac.commission_minor-ac.reversed_minor),0) AS verified_minor,count(*) FILTER(WHERE ac.net_minor IS NULL) AS pending_count,
      coalesce((SELECT sum(l.delta_minor) FROM public.affiliate_ledger l JOIN public.affiliate_commissions lc ON lc.id=l.commission_id WHERE l.currency=ac.currency AND (p_action<>'partner_overview' OR l.partner_id=partner) AND l.batch_id IS NULL AND l.available_at<=now() AND lc.state='verified'),0) AS eligible_minor,
      coalesce((SELECT sum(ab.amount_minor) FROM public.affiliate_batches ab WHERE ab.currency=ac.currency AND ab.status='paid_simulated' AND (p_action<>'partner_overview' OR ab.partner_id=partner)),0) AS paid_minor,
      coalesce(sum(ac.reversed_minor),0) AS clawback_minor FROM public.affiliate_commissions ac WHERE p_action<>'partner_overview' OR ac.partner_id=partner GROUP BY ac.currency) s),'[]'::jsonb));
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.capture_affiliate_commission(p_payment_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE p public.payment_logs%ROWTYPE; a public.affiliate_attributions%ROWTYPE; partner public.affiliate_partners%ROWTYPE; r public.affiliate_rules%ROWTYPE; first_paid boolean; rate integer; v_anchor timestamptz; v_paid_at timestamptz; v_status text;
BEGIN
  SELECT * INTO p FROM public.payment_logs WHERE id=p_payment_id;
  IF NOT FOUND OR p.provider<>'dodo' OR p.status<>'completed' OR p.fulfillment_status<>'fulfilled' OR p.environment IS NULL THEN RETURN; END IF;
  SELECT * INTO a FROM public.affiliate_attributions WHERE user_id=p.user_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO partner FROM public.affiliate_partners WHERE id=a.partner_id;
  v_paid_at:=coalesce(p.credited_at,p.updated_at,p.created_at);
  v_status:=public.affiliate_partner_status_at(a.partner_id,v_paid_at);
  IF v_status IN ('terminated','pending') OR partner.user_id=p.user_id THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-customer:'||p.user_id::text,0));
  IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p.id) THEN RETURN; END IF;
  SELECT * INTO r FROM public.affiliate_rules WHERE (partner_id=a.partner_id OR partner_id IS NULL)
    AND effective_at<=coalesce(p.credited_at,p.updated_at,p.created_at)
    ORDER BY (partner_id IS NOT NULL) DESC,effective_at DESC,id DESC LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  first_paid:=NOT EXISTS(SELECT 1 FROM public.payment_logs prior WHERE prior.user_id=p.user_id AND prior.environment=p.environment AND prior.status='completed' AND prior.id<>p.id
    AND (coalesce(prior.credited_at,prior.updated_at,prior.created_at),prior.id)<(coalesce(p.credited_at,p.updated_at,p.created_at),p.id)) AND NOT EXISTS(SELECT 1 FROM public.affiliate_commissions existing JOIN public.payment_logs paid ON paid.id=existing.payment_id WHERE paid.user_id=p.user_id AND existing.environment=p.environment AND (existing.rule_snapshot->>'first_order')::boolean);
  v_paid_at:=coalesce(p.credited_at,p.updated_at,p.created_at);
  SELECT min(coalesce(prior.credited_at,prior.updated_at,prior.created_at)) INTO v_anchor FROM public.payment_logs prior WHERE prior.user_id=p.user_id AND prior.environment=p.environment AND prior.status='completed';
  v_anchor:=coalesce(v_anchor,v_paid_at);
  rate:=CASE WHEN first_paid THEN r.first_bps WHEN r.mode='first_only' THEN 0 WHEN r.mode='limited' AND v_paid_at>=v_anchor+make_interval(months=>r.months) THEN 0 ELSE r.repeat_bps END;
  INSERT INTO public.affiliate_commissions(payment_id,partner_id,environment,currency,gross_minor,state,rule_snapshot,paid_at,mature_at)
  VALUES(p.id,a.partner_id,p.environment,coalesce(p.provider_currency,p.currency),CASE WHEN coalesce(p.provider_currency,p.currency)='USD' THEN round(coalesce(p.provider_amount,p.amount)*100)::bigint ELSE NULL END,CASE WHEN coalesce(p.provider_currency,p.currency)='USD' AND v_status='active' AND NOT private.affiliate_payment_has_unresolved_events(p.id) THEN 'pending_net' ELSE 'held' END,
    jsonb_build_object('rule_id',r.id,'first_bps',r.first_bps,'repeat_bps',r.repeat_bps,'mode',r.mode,'months',r.months,'first_order',first_paid,'rate_bps',rate,'policy_status','unconfirmed','snapshot_at','verified_payment','limited_start','simulation_first_successful_payment_no_reset','repeat_anchor_at',v_anchor,'repeat_expires_at',CASE WHEN r.mode='limited' THEN v_anchor+make_interval(months=>r.months) ELSE NULL END,'first_refund_restores_eligibility',false,'currency_supported',coalesce(p.provider_currency,p.currency)='USD','partner_status_at_payment',v_status,'hold_reason',CASE WHEN v_status='suspended' THEN 'partner_suspended_at_payment' WHEN coalesce(p.provider_currency,p.currency)<>'USD' THEN 'unsupported_currency' ELSE NULL END),
    coalesce(p.credited_at,p.updated_at,p.created_at),coalesce(p.credited_at,p.updated_at,p.created_at)+interval '30 days') ON CONFLICT(payment_id) DO NOTHING;
END $$;

-- Earlier builds permitted a manually understated cumulative refund. Reopen those
-- facts for review; financial history remains append-only, never silently recomputed.
CREATE TEMP TABLE affiliate_refund_recheck ON COMMIT DROP AS
 SELECT ac.id AS commission_id,p.environment,p.provider_payment_id FROM public.affiliate_commissions ac JOIN public.payment_logs p ON p.id=ac.payment_id
 WHERE EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id AND e.event_type='refund.succeeded' AND e.resolved)
 AND (
   EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id AND e.event_type='refund.succeeded'
     AND (nullif(trim(e.provider_event_id),'') IS NULL OR e.amount_minor IS NULL OR e.amount_minor<=0 OR e.currency IS DISTINCT FROM ac.currency OR e.fact_conflict))
   OR ac.refunded_gross_minor::numeric IS DISTINCT FROM (SELECT sum(r.amount_minor) FROM (
     SELECT e.provider_event_id,max(e.amount_minor) AS amount_minor FROM public.affiliate_provider_events e
     WHERE e.environment=p.environment AND e.provider_payment_id=p.provider_payment_id AND e.event_type='refund.succeeded' GROUP BY e.provider_event_id) r)
 );
UPDATE public.affiliate_provider_events e SET resolved=false FROM affiliate_refund_recheck r WHERE e.environment=r.environment AND e.provider_payment_id=r.provider_payment_id AND e.event_type='refund.succeeded';
UPDATE public.affiliate_commissions ac SET state='held' FROM affiliate_refund_recheck r WHERE ac.id=r.commission_id;
UPDATE public.affiliate_batches b SET status='unknown' WHERE b.status IN ('draft','approved','submitted') AND EXISTS(SELECT 1 FROM public.affiliate_ledger l JOIN affiliate_refund_recheck r ON r.commission_id=l.commission_id WHERE l.batch_id=b.id);
