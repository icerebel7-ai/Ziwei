-- Preserve historical earned orders when recovery runs after partner status changes.
ALTER TABLE public.affiliate_commissions
 ADD COLUMN IF NOT EXISTS hold_released_at timestamptz,
 ADD COLUMN IF NOT EXISTS hold_release_evidence text;
CREATE INDEX IF NOT EXISTS affiliate_identity_audit_status_time_idx
 ON private.affiliate_identity_audit(partner_id,created_at DESC,id DESC);

-- Narrow, service-only privileged lookup; private audit rows remain inaccessible.
CREATE FUNCTION public.affiliate_partner_status_at(p_partner_id uuid,p_paid_at timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_status text; v_has_history boolean;
BEGIN
 SELECT EXISTS(SELECT 1 FROM private.affiliate_identity_audit WHERE partner_id=p_partner_id) INTO v_has_history;
 IF NOT v_has_history THEN
   SELECT status INTO v_status FROM public.affiliate_partners WHERE id=p_partner_id;
   RETURN coalesce(v_status,'pending');
 END IF;
 SELECT after_data->>'status' INTO v_status FROM private.affiliate_identity_audit
 WHERE partner_id=p_partner_id AND created_at<=p_paid_at ORDER BY created_at DESC,id DESC LIMIT 1;
 IF v_status IS NULL THEN
   SELECT before_data->>'status' INTO v_status FROM private.affiliate_identity_audit
   WHERE partner_id=p_partner_id ORDER BY created_at,id LIMIT 1;
 END IF;
 RETURN CASE WHEN v_status IN ('active','suspended','terminated','pending') THEN v_status ELSE 'pending' END;
END $$;
REVOKE ALL ON FUNCTION public.affiliate_partner_status_at(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_partner_status_at(uuid,timestamptz) TO service_role;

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
  VALUES(p.id,a.partner_id,p.environment,coalesce(p.provider_currency,p.currency),CASE WHEN coalesce(p.provider_currency,p.currency)='USD' THEN round(coalesce(p.provider_amount,p.amount)*100)::bigint ELSE NULL END,CASE WHEN coalesce(p.provider_currency,p.currency)='USD' AND v_status='active' THEN 'pending_net' ELSE 'held' END,
    jsonb_build_object('rule_id',r.id,'first_bps',r.first_bps,'repeat_bps',r.repeat_bps,'mode',r.mode,'months',r.months,'first_order',first_paid,'rate_bps',rate,'policy_status','unconfirmed','snapshot_at','verified_payment','limited_start','simulation_first_successful_payment_no_reset','repeat_anchor_at',v_anchor,'repeat_expires_at',CASE WHEN r.mode='limited' THEN v_anchor+make_interval(months=>r.months) ELSE NULL END,'first_refund_restores_eligibility',false,'currency_supported',coalesce(p.provider_currency,p.currency)='USD','partner_status_at_payment',v_status,'hold_reason',CASE WHEN v_status='suspended' THEN 'partner_suspended_at_payment' WHEN coalesce(p.provider_currency,p.currency)<>'USD' THEN 'unsupported_currency' ELSE NULL END),
    coalesce(p.credited_at,p.updated_at,p.created_at),coalesce(p.credited_at,p.updated_at,p.created_at)+interval '30 days') ON CONFLICT(payment_id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.affiliate_finance(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE admin boolean; partner uuid; c public.affiliate_commissions%ROWTYPE; b public.affiliate_batches%ROWTYPE; v_partner uuid; gross bigint; tax bigint; fee bigint; fx bigint; net bigint; rate integer; amount bigint; v_currency text; v_evidence text; result jsonb; rule_mode text; v_months integer; next_status text; v_event public.affiliate_provider_events%ROWTYPE; refund_total bigint; target_reversed bigint; delta bigint;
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
    PERFORM public.capture_affiliate_commission(p.id) FROM public.payment_logs p WHERE p.status='completed' AND p.fulfillment_status='fulfilled' AND NOT EXISTS(SELECT 1 FROM public.affiliate_commissions c WHERE c.payment_id=p.id);
  ELSIF p_action='release_hold' THEN
    SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=(p_payload->>'payment_id')::uuid FOR UPDATE;
    IF NOT FOUND OR c.environment<>'test_mode' OR c.currency<>'USD' OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Only explicit USD test hold review is enabled'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id AND status='active' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Partner must be active before releasing a suspension hold'; END IF;
    IF c.rule_snapshot->>'partner_status_at_payment' IS DISTINCT FROM 'suspended' THEN RAISE EXCEPTION 'This is not a suspension hold'; END IF;
    v_evidence:=trim(p_payload->>'evidence');
    IF v_evidence IS NULL OR length(v_evidence)<3 THEN RAISE EXCEPTION 'Hold review evidence required'; END IF;
    IF EXISTS(SELECT 1 FROM public.affiliate_provider_events e JOIN public.payment_logs p ON p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment WHERE p.id=c.payment_id AND NOT e.resolved AND e.event_type<>'refund.failed') THEN RAISE EXCEPTION 'Resolve provider events before releasing a suspension hold'; END IF;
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
    UPDATE public.affiliate_commissions SET net_minor=net,tax_minor=tax,payment_fee_minor=fee,fx_fee_minor=fx,commission_minor=amount,state=CASE WHEN EXISTS(SELECT 1 FROM public.affiliate_provider_events e JOIN public.payment_logs p ON p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment WHERE p.id=c.payment_id AND NOT e.resolved AND e.event_type<>'refund.failed') THEN 'held' ELSE 'verified' END,evidence=v_evidence,simulation=true WHERE id=c.id;
    INSERT INTO public.affiliate_ledger(commission_id,partner_id,currency,delta_minor,kind,source_key,available_at) VALUES(c.id,c.partner_id,c.currency,amount,'commission','commission:'||c.id::text,c.mature_at);
  ELSIF p_action='review_event' THEN
    SELECT * INTO v_event FROM public.affiliate_provider_events WHERE id=(p_payload->>'event_id')::uuid FOR UPDATE;
    IF NOT FOUND OR v_event.environment<>'test_mode' OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Only test event review is enabled'; END IF;
    v_evidence:=trim(p_payload->>'evidence'); IF v_evidence IS NULL OR length(v_evidence)<3 THEN RAISE EXCEPTION 'Evidence required'; END IF;
    SELECT ac.* INTO c FROM public.affiliate_commissions ac JOIN public.payment_logs p ON p.id=ac.payment_id WHERE p.provider_payment_id=v_event.provider_payment_id AND p.environment=v_event.environment FOR UPDATE OF ac;
    IF NOT FOUND THEN RAISE EXCEPTION 'Payment commission not found'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
    IF v_event.resolved THEN RETURN jsonb_build_object('already_reviewed',true); END IF;
    IF v_event.event_type IN ('refund.succeeded','dispute.accepted','dispute.expired','dispute.lost') THEN
      IF c.commission_minor IS NULL THEN RAISE EXCEPTION 'Original net must be verified before a reversal'; END IF;
      refund_total:=(p_payload->>'cumulative_refunded_gross_minor')::bigint;
      IF refund_total IS NULL OR refund_total<0 OR refund_total>c.gross_minor THEN RAISE EXCEPTION 'Invalid cumulative refund'; END IF;
      target_reversed:=CASE WHEN c.gross_minor=0 THEN 0 ELSE round(c.commission_minor::numeric*refund_total/c.gross_minor)::bigint END;
      IF target_reversed<c.reversed_minor THEN RAISE EXCEPTION 'Reversal cannot shrink'; END IF;
      delta:=target_reversed-c.reversed_minor;
      IF delta>0 THEN INSERT INTO public.affiliate_ledger(commission_id,partner_id,currency,delta_minor,kind,source_key,available_at) VALUES(c.id,c.partner_id,c.currency,-delta,'refund','event:'||v_event.id::text,now()); END IF;
      UPDATE public.affiliate_commissions SET reversed_minor=target_reversed,refunded_gross_minor=refund_total WHERE id=c.id;
    ELSIF v_event.event_type NOT IN ('refund.failed','dispute.cancelled','dispute.won') THEN RAISE EXCEPTION 'Open disputes must stay held'; END IF;
    UPDATE public.affiliate_provider_events SET resolved=true WHERE id=v_event.id OR (v_event.provider_event_id IS NOT NULL AND provider_event_id=v_event.provider_event_id AND environment=v_event.environment AND event_type LIKE 'dispute.%' AND v_event.event_type IN ('dispute.won','dispute.cancelled','dispute.accepted','dispute.expired','dispute.lost'));
    UPDATE public.affiliate_commissions SET state=CASE WHEN rule_snapshot->>'partner_status_at_payment'='suspended' AND hold_released_at IS NULL THEN 'held' WHEN EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.provider_payment_id=v_event.provider_payment_id AND e.environment=v_event.environment AND NOT e.resolved AND e.event_type<>'refund.failed') THEN 'held' WHEN net_minor IS NULL THEN 'pending_net' ELSE 'verified' END WHERE id=c.id;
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
