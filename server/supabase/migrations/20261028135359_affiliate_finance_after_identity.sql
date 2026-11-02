-- Cash commissions are separate from credits. This release supports test simulations only.
CREATE TABLE public.affiliate_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  first_bps integer NOT NULL CHECK (first_bps BETWEEN 0 AND 10000),
  repeat_bps integer NOT NULL CHECK (repeat_bps BETWEEN 0 AND 10000),
  mode text NOT NULL CHECK (mode IN ('first_only','limited','lifetime')),
  months integer CHECK (months BETWEEN 1 AND 120),
  effective_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  CHECK (mode <> 'limited' OR months IS NOT NULL)
);
CREATE INDEX affiliate_rules_partner_time ON public.affiliate_rules(partner_id,effective_at DESC);
CREATE TABLE public.affiliate_finance_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  fee_policy jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.affiliate_finance_settings(id) VALUES (true);
INSERT INTO public.affiliate_rules(first_bps,repeat_bps,mode) VALUES (4000,4000,'first_only');
CREATE TABLE public.affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL UNIQUE REFERENCES public.payment_logs(id) ON DELETE RESTRICT,
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  environment text NOT NULL CHECK (environment IN ('test_mode','live_mode')),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  gross_minor bigint CHECK (gross_minor BETWEEN 0 AND 9007199254740991),
  tax_minor bigint CHECK (tax_minor BETWEEN 0 AND 9007199254740991),
  payment_fee_minor bigint CHECK (payment_fee_minor BETWEEN 0 AND 9007199254740991),
  fx_fee_minor bigint CHECK (fx_fee_minor BETWEEN 0 AND 9007199254740991),
  refunded_gross_minor bigint NOT NULL DEFAULT 0 CHECK (refunded_gross_minor >= 0),
  net_minor bigint CHECK (net_minor BETWEEN 0 AND 9007199254740991),
  commission_minor bigint CHECK (commission_minor BETWEEN 0 AND 9007199254740991),
  reversed_minor bigint NOT NULL DEFAULT 0 CHECK (reversed_minor >= 0),
  state text NOT NULL DEFAULT 'pending_net' CHECK (state IN ('pending_net','verified','held')),
  rule_snapshot jsonb NOT NULL,
  paid_at timestamptz NOT NULL,
  mature_at timestamptz NOT NULL,
  evidence text,
  simulation boolean NOT NULL DEFAULT false,
  CHECK (commission_minor IS NULL OR reversed_minor <= commission_minor)
);
CREATE INDEX affiliate_commissions_partner ON public.affiliate_commissions(partner_id,mature_at);
CREATE TABLE public.affiliate_provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  environment text NOT NULL CHECK (environment IN ('test_mode','live_mode')),
  webhook_id text NOT NULL,
  event_type text NOT NULL,
  provider_payment_id text NOT NULL,
  provider_event_id text,
  amount_minor bigint CHECK (amount_minor BETWEEN 0 AND 9007199254740991),
  currency text,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(environment,webhook_id)
);
CREATE UNIQUE INDEX affiliate_provider_resource_event ON public.affiliate_provider_events(environment,event_type,provider_event_id) WHERE provider_event_id IS NOT NULL;
CREATE TABLE public.affiliate_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint NOT NULL CHECK (amount_minor BETWEEN 1 AND 9007199254740991),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','submitted','unknown','failed','paid_simulated')),
  simulation boolean NOT NULL DEFAULT true CHECK (simulation),
  receipt_reference text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.affiliate_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commission_id uuid NOT NULL REFERENCES public.affiliate_commissions(id) ON DELETE RESTRICT,
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  currency text NOT NULL,
  delta_minor bigint NOT NULL CHECK (delta_minor BETWEEN -9007199254740991 AND 9007199254740991),
  kind text NOT NULL CHECK (kind IN ('commission','refund')),
  source_key text NOT NULL UNIQUE,
  available_at timestamptz NOT NULL,
  batch_id uuid REFERENCES public.affiliate_batches(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_ledger_unbatched ON public.affiliate_ledger(partner_id,currency,available_at) WHERE batch_id IS NULL;
CREATE TABLE public.affiliate_batch_items (
  batch_id uuid NOT NULL REFERENCES public.affiliate_batches(id) ON DELETE RESTRICT,
  ledger_id uuid NOT NULL REFERENCES public.affiliate_ledger(id) ON DELETE RESTRICT,
  PRIMARY KEY(batch_id,ledger_id)
);
CREATE TABLE public.affiliate_finance_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action text NOT NULL,
  details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE n text; BEGIN
  FOREACH n IN ARRAY ARRAY['affiliate_rules','affiliate_finance_settings','affiliate_commissions','affiliate_provider_events','affiliate_batches','affiliate_ledger','affiliate_batch_items','affiliate_finance_audit'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',n);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',n);
    EXECUTE format('GRANT ALL ON public.%I TO service_role',n);
  END LOOP;
END $$;
GRANT USAGE,SELECT ON SEQUENCE public.affiliate_finance_audit_id_seq TO service_role;

-- Called only by the payment trigger or service-only finance recovery action.
CREATE FUNCTION public.capture_affiliate_commission(p_payment_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE p public.payment_logs%ROWTYPE; a public.affiliate_attributions%ROWTYPE; partner public.affiliate_partners%ROWTYPE; r public.affiliate_rules%ROWTYPE; first_paid boolean; rate integer;
BEGIN
  SELECT * INTO p FROM public.payment_logs WHERE id=p_payment_id;
  IF NOT FOUND OR p.provider<>'dodo' OR p.status<>'completed' OR p.fulfillment_status<>'fulfilled' OR p.environment IS NULL THEN RETURN; END IF;
  SELECT * INTO a FROM public.affiliate_attributions WHERE user_id=p.user_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO partner FROM public.affiliate_partners WHERE id=a.partner_id;
  IF partner.status<>'active' OR partner.user_id=p.user_id THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-customer:'||p.user_id::text,0));
  IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p.id) THEN RETURN; END IF;
  SELECT * INTO r FROM public.affiliate_rules WHERE (partner_id=a.partner_id OR partner_id IS NULL)
    AND effective_at<=coalesce(p.credited_at,p.updated_at,p.created_at)
    ORDER BY (partner_id IS NOT NULL) DESC,effective_at DESC,id DESC LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  first_paid:=NOT EXISTS(SELECT 1 FROM public.payment_logs prior WHERE prior.user_id=p.user_id AND prior.status='completed' AND prior.id<>p.id
    AND (coalesce(prior.credited_at,prior.updated_at,prior.created_at),prior.id)<(coalesce(p.credited_at,p.updated_at,p.created_at),p.id));
  rate:=CASE WHEN first_paid THEN r.first_bps WHEN r.mode='first_only' THEN 0 ELSE r.repeat_bps END;
  INSERT INTO public.affiliate_commissions(payment_id,partner_id,environment,currency,gross_minor,state,rule_snapshot,paid_at,mature_at)
  VALUES(p.id,a.partner_id,p.environment,coalesce(p.provider_currency,p.currency),CASE WHEN coalesce(p.provider_currency,p.currency)='USD' THEN round(coalesce(p.provider_amount,p.amount)*100)::bigint ELSE NULL END,CASE WHEN coalesce(p.provider_currency,p.currency)='USD' THEN 'pending_net' ELSE 'held' END,
    jsonb_build_object('rule_id',r.id,'first_bps',r.first_bps,'repeat_bps',r.repeat_bps,'mode',r.mode,'months',r.months,'first_order',first_paid,'rate_bps',rate,'policy_status','unconfirmed','snapshot_at','verified_payment','limited_start','unconfirmed','currency_supported',coalesce(p.provider_currency,p.currency)='USD'),
    coalesce(p.credited_at,p.updated_at,p.created_at),coalesce(p.credited_at,p.updated_at,p.created_at)+interval '30 days') ON CONFLICT(payment_id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.capture_affiliate_commission(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.capture_affiliate_commission(uuid) TO service_role;

CREATE FUNCTION public.affiliate_payment_capture_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status='completed' AND NEW.fulfillment_status='fulfilled' THEN
    BEGIN PERFORM public.capture_affiliate_commission(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      -- Payment credit fulfillment remains independent; sync_payments retries capture.
      RAISE WARNING 'Affiliate capture deferred for payment %',NEW.id;
    END;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.affiliate_payment_capture_trigger() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER affiliate_capture_payment AFTER INSERT OR UPDATE OF status,fulfillment_status ON public.payment_logs FOR EACH ROW EXECUTE FUNCTION public.affiliate_payment_capture_trigger();

-- Persist a verified event before acknowledging it. Metadata never determines ownership.
CREATE FUNCTION public.record_affiliate_provider_event(p_environment text,p_webhook_id text,p_event_type text,p_provider_payment_id text,p_provider_event_id text DEFAULT NULL,p_amount_minor bigint DEFAULT NULL,p_currency text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE e uuid; c public.affiliate_commissions%ROWTYPE;
BEGIN
  IF p_environment NOT IN ('test_mode','live_mode') OR length(coalesce(p_webhook_id,''))=0 OR length(coalesce(p_provider_payment_id,''))=0 THEN RAISE EXCEPTION 'Invalid event'; END IF;
  IF p_event_type NOT IN ('refund.succeeded','refund.failed','dispute.opened','dispute.challenged','dispute.accepted','dispute.cancelled','dispute.expired','dispute.won','dispute.lost') THEN RAISE EXCEPTION 'Unsupported event'; END IF;
  INSERT INTO public.affiliate_provider_events(environment,webhook_id,event_type,provider_payment_id,provider_event_id,amount_minor,currency)
  VALUES(p_environment,p_webhook_id,p_event_type,p_provider_payment_id,p_provider_event_id,p_amount_minor,upper(p_currency)) ON CONFLICT DO NOTHING RETURNING id INTO e;
  IF e IS NULL THEN RETURN jsonb_build_object('duplicate',true); END IF;
  SELECT ac.* INTO c FROM public.affiliate_commissions ac JOIN public.payment_logs p ON p.id=ac.payment_id WHERE p.provider='dodo' AND p.provider_payment_id=p_provider_payment_id AND p.environment=p_environment FOR UPDATE OF ac;
  IF FOUND AND p_event_type<>'refund.failed' THEN
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
    UPDATE public.affiliate_commissions SET state='held' WHERE id=c.id;
    UPDATE public.affiliate_batches b SET status='unknown' WHERE b.id IN (SELECT batch_id FROM public.affiliate_ledger WHERE commission_id=c.id) AND b.status IN ('draft','approved','submitted');
  END IF;
  RETURN jsonb_build_object('recorded',true,'requires_review',true);
END $$;
REVOKE ALL ON FUNCTION public.record_affiliate_provider_event(text,text,text,text,text,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_affiliate_provider_event(text,text,text,text,text,bigint,text) TO service_role;

CREATE FUNCTION public.affiliate_finance(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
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
  ELSIF p_action='verify_net' THEN
    SELECT * INTO c FROM public.affiliate_commissions WHERE payment_id=(p_payload->>'payment_id')::uuid FOR UPDATE;
    IF NOT FOUND OR c.environment<>'test_mode' OR c.currency<>'USD' OR p_payload->'simulation' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Only explicit test simulation net verification is enabled'; END IF;
    PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
    IF c.net_minor IS NOT NULL THEN RAISE EXCEPTION 'Verified entries are immutable; use a reviewed adjustment'; END IF;
    v_evidence:=trim(p_payload->>'evidence'); v_currency:=upper(p_payload->>'currency');
    gross:=(p_payload->>'gross_minor')::bigint; tax:=(p_payload->>'tax_minor')::bigint; fee:=(p_payload->>'payment_fee_minor')::bigint; fx:=(p_payload->>'fx_fee_minor')::bigint;
    IF v_evidence IS NULL OR length(v_evidence)<3 OR v_currency IS DISTINCT FROM c.currency OR gross IS NULL OR tax IS NULL OR fee IS NULL OR fx IS NULL OR least(gross,tax,fee,fx)<0 OR gross<>c.gross_minor OR greatest(gross,tax,fee,fx)>9007199254740991 THEN RAISE EXCEPTION 'Supply matching minor amounts, currency and evidence'; END IF;
    net:=gross-tax-fee-fx; IF net<0 THEN RAISE EXCEPTION 'Fees exceed gross'; END IF;
    rate:=(c.rule_snapshot->>'rate_bps')::integer;
    IF c.rule_snapshot->>'mode'='limited' AND NOT (c.rule_snapshot->>'first_order')::boolean THEN RAISE EXCEPTION 'Limited repeat start policy is not confirmed'; END IF;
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
    UPDATE public.affiliate_commissions SET state=CASE WHEN EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE e.provider_payment_id=v_event.provider_payment_id AND e.environment=v_event.environment AND NOT e.resolved AND e.event_type<>'refund.failed') THEN 'held' WHEN net_minor IS NULL THEN 'pending_net' ELSE 'verified' END WHERE id=c.id;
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
    'commissions',coalesce((SELECT jsonb_agg(CASE WHEN p_action='partner_overview' THEN to_jsonb(ac)-'evidence' ELSE to_jsonb(ac) END) FROM public.affiliate_commissions ac WHERE p_action<>'partner_overview' OR ac.partner_id=partner),'[]'::jsonb),
    'batches',coalesce((SELECT jsonb_agg(to_jsonb(ab)-'created_by') FROM public.affiliate_batches ab WHERE p_action<>'partner_overview' OR ab.partner_id=partner),'[]'::jsonb),
    'events',CASE WHEN admin AND p_action<>'partner_overview' THEN coalesce((SELECT jsonb_agg(to_jsonb(e)) FROM public.affiliate_provider_events e),'[]'::jsonb) ELSE '[]'::jsonb END,
    'summary',coalesce((SELECT jsonb_agg(s) FROM (SELECT ac.currency,coalesce(sum(ac.gross_minor),0) AS gross_minor,coalesce(sum(ac.net_minor),0) AS net_minor,coalesce((SELECT sum(dl.delta_minor) FROM public.affiliate_ledger dl LEFT JOIN public.affiliate_batches db ON db.id=dl.batch_id WHERE dl.currency=ac.currency AND db.status IS DISTINCT FROM 'paid_simulated' AND (p_action<>'partner_overview' OR dl.partner_id=partner)),0) AS commission_due_minor,CASE WHEN bool_or(ac.refunded_gross_minor>0 OR ac.state='held') THEN NULL ELSE sum(ac.net_minor-ac.commission_minor) END AS company_before_aggregate_minor,NULL::bigint AS final_company_minor,coalesce(sum(ac.commission_minor-ac.reversed_minor),0) AS verified_minor,count(*) FILTER(WHERE ac.net_minor IS NULL) AS pending_count,
      coalesce((SELECT sum(l.delta_minor) FROM public.affiliate_ledger l JOIN public.affiliate_commissions lc ON lc.id=l.commission_id WHERE l.currency=ac.currency AND (p_action<>'partner_overview' OR l.partner_id=partner) AND l.batch_id IS NULL AND l.available_at<=now() AND lc.state='verified'),0) AS eligible_minor,
      coalesce((SELECT sum(ab.amount_minor) FROM public.affiliate_batches ab WHERE ab.currency=ac.currency AND ab.status='paid_simulated' AND (p_action<>'partner_overview' OR ab.partner_id=partner)),0) AS paid_minor,
      coalesce(sum(ac.reversed_minor),0) AS clawback_minor FROM public.affiliate_commissions ac WHERE p_action<>'partner_overview' OR ac.partner_id=partner GROUP BY ac.currency) s),'[]'::jsonb));
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.affiliate_finance(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_finance(uuid,text,jsonb) TO service_role;
