-- Trusted payment occurrence is independent from the time credits were granted.
ALTER TABLE public.payment_logs ADD COLUMN provider_paid_at timestamptz,
 ADD COLUMN affiliate_fact_required boolean NOT NULL DEFAULT false;

CREATE TABLE private.affiliate_payment_inbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 environment text NOT NULL CHECK(environment IN ('test_mode','live_mode')),
 webhook_id text NOT NULL,
 payment_id uuid REFERENCES public.payment_logs(id) ON DELETE RESTRICT,
 normalized_fact jsonb NOT NULL,
 state text NOT NULL DEFAULT 'received' CHECK(state IN ('received','reconciliation_required','conflict','fulfillment_pending','fulfilled','awaiting_evidence')),
 reason_code text,
 received_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(environment,webhook_id)
);
CREATE INDEX affiliate_payment_inbox_payment ON private.affiliate_payment_inbox(payment_id);
CREATE TABLE private.affiliate_payment_receipts (
 inbox_id uuid NOT NULL REFERENCES private.affiliate_payment_inbox(id) ON DELETE RESTRICT,
 body_sha256 text NOT NULL CHECK(body_sha256 ~ '^[0-9a-f]{64}$'),
 received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(inbox_id,body_sha256)
);
CREATE TABLE private.affiliate_payment_fact_conflicts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 inbox_id uuid NOT NULL REFERENCES private.affiliate_payment_inbox(id) ON DELETE RESTRICT,
 normalized_fact jsonb NOT NULL,
 body_sha256 text NOT NULL CHECK(body_sha256 ~ '^[0-9a-f]{64}$'),
 received_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(inbox_id,body_sha256)
);
CREATE TABLE private.affiliate_commission_jobs (
 payment_id uuid PRIMARY KEY REFERENCES public.payment_logs(id) ON DELETE RESTRICT,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','awaiting_evidence','completed')),
 reason_code text,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 last_error_code text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_commission_jobs_retry ON private.affiliate_commission_jobs(updated_at,payment_id) WHERE state='pending';
ALTER TABLE private.affiliate_payment_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_payment_fact_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_commission_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_payment_inbox,private.affiliate_payment_receipts,private.affiliate_payment_fact_conflicts,private.affiliate_commission_jobs FROM PUBLIC,anon,authenticated;
GRANT ALL ON private.affiliate_payment_inbox,private.affiliate_payment_receipts,private.affiliate_payment_fact_conflicts,private.affiliate_commission_jobs TO service_role;

-- Projection is repeated server-side: customer/card/billing or arbitrary keys never persist.
CREATE FUNCTION private.normalize_affiliate_payment_fact(f jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object(
 'payload_type',CASE WHEN jsonb_typeof(f->'payload_type')='string' AND length(f->>'payload_type')<=32 THEN f->>'payload_type' END,
 'status',CASE WHEN jsonb_typeof(f->'status')='string' AND length(f->>'status')<=32 THEN f->>'status' END,
 'payment_id',CASE WHEN jsonb_typeof(f->'payment_id')='string' AND f->>'payment_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN lower(f->>'payment_id') END,
 'user_id',CASE WHEN jsonb_typeof(f->'user_id')='string' AND f->>'user_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN lower(f->>'user_id') END,
 'package_id',CASE WHEN jsonb_typeof(f->'package_id')='string' AND f->>'package_id' ~ '^[A-Za-z0-9_-]{1,100}$' THEN f->>'package_id' END,
 'provider_payment_id',CASE WHEN jsonb_typeof(f->'provider_payment_id')='string' AND f->>'provider_payment_id' ~ '^[A-Za-z0-9_:-]{1,200}$' THEN f->>'provider_payment_id' END,
 'checkout_session_id',CASE WHEN jsonb_typeof(f->'checkout_session_id')='string' AND f->>'checkout_session_id' ~ '^[A-Za-z0-9_:-]{1,200}$' THEN f->>'checkout_session_id' END,
 'product_cart',CASE WHEN jsonb_typeof(f->'product_cart')='array' THEN CASE WHEN jsonb_array_length(f->'product_cart')<=10 THEN (SELECT jsonb_agg(jsonb_build_object('product_id',CASE WHEN jsonb_typeof(v->'product_id')='string' AND v->>'product_id' ~ '^[A-Za-z0-9_:-]{1,200}$' THEN v->>'product_id' END,'quantity',CASE WHEN jsonb_typeof(v->'quantity')='number' THEN v->'quantity' END) ORDER BY ord) FROM jsonb_array_elements(f->'product_cart') WITH ORDINALITY t(v,ord)) END END,
 'amount_minor',CASE WHEN jsonb_typeof(f->'amount_minor')='number' THEN f->'amount_minor' END,
 'currency',CASE WHEN jsonb_typeof(f->'currency')='string' AND f->>'currency' ~ '^[A-Za-z]{3}$' THEN upper(f->>'currency') END,
 'occurred_at',CASE WHEN jsonb_typeof(f->'occurred_at')='string' AND f->>'occurred_at' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$' THEN f->>'occurred_at' END)
$$;
REVOKE ALL ON FUNCTION private.normalize_affiliate_payment_fact(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.normalize_affiliate_payment_fact(jsonb) TO service_role;

CREATE FUNCTION private.affiliate_payment_fact_blocked(p_payment_id uuid) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.payment_logs p WHERE p.id=p_payment_id AND (
   (p.affiliate_fact_required AND p.provider_paid_at IS NULL)
   OR EXISTS(SELECT 1 FROM private.affiliate_commission_jobs j WHERE j.payment_id=p.id AND j.state='awaiting_evidence')
   OR EXISTS(SELECT 1 FROM public.payment_logs other JOIN private.affiliate_commission_jobs j ON j.payment_id=other.id
     WHERE other.user_id=p.user_id AND other.environment=p.environment AND other.status='completed' AND other.fulfillment_status='fulfilled'
       AND ((other.affiliate_fact_required AND other.provider_paid_at IS NULL) OR j.reason_code IN ('payment_fact_conflict','payment_ordering_review')))
 ))
$$;
REVOKE ALL ON FUNCTION private.affiliate_payment_fact_blocked(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_payment_fact_blocked(uuid) TO service_role;

CREATE FUNCTION private.hold_affiliate_payment_customer(p_user_id uuid,p_environment text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 UPDATE public.affiliate_commissions c SET state='held' FROM public.payment_logs p WHERE p.id=c.payment_id AND p.user_id=p_user_id AND p.environment=p_environment;
 UPDATE public.affiliate_batches b SET status='unknown' WHERE b.status IN ('draft','approved','submitted') AND EXISTS(
 SELECT 1 FROM public.affiliate_ledger l JOIN public.affiliate_commissions c ON c.id=l.commission_id JOIN public.payment_logs p ON p.id=c.payment_id WHERE l.batch_id=b.id AND p.user_id=p_user_id AND p.environment=p_environment);
END $$;
REVOKE ALL ON FUNCTION private.hold_affiliate_payment_customer(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.hold_affiliate_payment_customer(uuid,text) TO service_role;

-- Callers hold the provider lock before any payment/job/customer row lock.
CREATE FUNCTION private.process_affiliate_commission_job(p_payment_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE p public.payment_logs%ROWTYPE; j private.affiliate_commission_jobs%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
 SELECT * INTO p FROM public.payment_logs WHERE id=p_payment_id FOR UPDATE;
 SELECT * INTO j FROM private.affiliate_commission_jobs WHERE payment_id=p_payment_id FOR UPDATE;
 IF NOT FOUND OR j.state='completed' THEN RETURN; END IF;
 IF j.reason_code IN ('payment_fact_conflict','payment_ordering_review') THEN RETURN; END IF;
 IF p.status<>'completed' OR p.fulfillment_status<>'fulfilled' THEN RETURN; END IF;
 IF p.provider_paid_at IS NULL THEN
  UPDATE private.affiliate_commission_jobs SET state='awaiting_evidence',reason_code='payment_time_required',updated_at=now() WHERE payment_id=p.id;
  RETURN;
 END IF;
 IF EXISTS(SELECT 1 FROM public.payment_logs other JOIN private.affiliate_commission_jobs oj ON oj.payment_id=other.id WHERE other.user_id=p.user_id AND other.environment=p.environment AND other.status='completed' AND other.fulfillment_status='fulfilled' AND other.id<>p.id AND ((other.affiliate_fact_required AND other.provider_paid_at IS NULL) OR oj.reason_code IN ('payment_fact_conflict','payment_ordering_review'))) THEN
  UPDATE private.affiliate_commission_jobs SET state='awaiting_evidence',reason_code='customer_payment_time_unknown',updated_at=now() WHERE payment_id=p.id;
  RETURN;
 END IF;
 -- Existing legacy snapshots are immutable even when a delayed provider fact disagrees.
 IF EXISTS(SELECT 1 FROM public.affiliate_commissions c WHERE c.payment_id=p.id AND c.paid_at IS DISTINCT FROM p.provider_paid_at) THEN
  UPDATE private.affiliate_commission_jobs SET state='awaiting_evidence',reason_code='payment_ordering_review',updated_at=now() WHERE payment_id=p.id;
  PERFORM private.hold_affiliate_payment_customer(p.user_id,p.environment);
  RETURN;
 END IF;
 -- A previously captured later payment cannot be silently renumbered or repriced.
 IF EXISTS(SELECT 1 FROM public.affiliate_commissions c JOIN public.payment_logs other ON other.id=c.payment_id WHERE other.user_id=p.user_id AND other.environment=p.environment AND other.id<>p.id AND c.paid_at>p.provider_paid_at) THEN
  UPDATE private.affiliate_commission_jobs SET state='awaiting_evidence',reason_code='payment_ordering_review',updated_at=now() WHERE payment_id=p.id;
  PERFORM private.hold_affiliate_payment_customer(p.user_id,p.environment);
  RETURN;
 END IF;
 UPDATE private.affiliate_commission_jobs SET state='pending',reason_code=NULL,attempts=attempts+1,last_error_code=NULL,updated_at=now() WHERE payment_id=p.id;
 BEGIN
  PERFORM public.capture_affiliate_commission(p.id);
  IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE payment_id=p.id) OR NOT EXISTS(SELECT 1 FROM public.affiliate_attributions WHERE user_id=p.user_id) THEN
   UPDATE private.affiliate_commission_jobs SET state='completed',reason_code=NULL,updated_at=now() WHERE payment_id=p.id;
  ELSE
   UPDATE private.affiliate_commission_jobs SET state='awaiting_evidence',reason_code='capture_eligibility_review',updated_at=now() WHERE payment_id=p.id;
  END IF;
 EXCEPTION WHEN OTHERS THEN
  UPDATE private.affiliate_commission_jobs SET state='pending',reason_code='capture_retry',last_error_code=SQLSTATE,updated_at=now() WHERE payment_id=p.id;
 END;
END $$;
REVOKE ALL ON FUNCTION private.process_affiliate_commission_job(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.process_affiliate_commission_job(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.affiliate_payment_capture_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status='completed' AND NEW.fulfillment_status='fulfilled' THEN
  IF NEW.affiliate_fact_required THEN
   BEGIN PERFORM private.process_affiliate_commission_job(NEW.id);
   EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Affiliate durable job deferred for payment %',NEW.id; END;
  ELSE
   BEGIN PERFORM public.capture_affiliate_commission(NEW.id);
   EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Affiliate capture deferred for payment %',NEW.id; END;
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.record_affiliate_payment_fact(p_environment text,p_webhook_id text,p_body_sha256 text,p_fact jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE f jsonb; e private.affiliate_payment_inbox%ROWTYPE; prior private.affiliate_payment_inbox%ROWTYPE; p public.payment_logs%ROWTYPE;
 candidate uuid; amount bigint; occurrence timestamptz; reason text; completion jsonb; was_fulfilled boolean; other uuid; job private.affiliate_commission_jobs%ROWTYPE;
BEGIN
 IF p_environment IS NULL OR p_environment NOT IN ('test_mode','live_mode') OR p_webhook_id IS NULL OR p_webhook_id !~ '^[A-Za-z0-9_:-]{1,200}$' OR p_body_sha256 IS NULL OR p_body_sha256 !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid fact envelope'; END IF;
 f:=private.normalize_affiliate_payment_fact(p_fact);
 candidate:=(f->>'payment_id')::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
 SELECT * INTO e FROM private.affiliate_payment_inbox WHERE environment=p_environment AND webhook_id=p_webhook_id FOR UPDATE;
 IF FOUND THEN
  INSERT INTO private.affiliate_payment_receipts(inbox_id,body_sha256) VALUES(e.id,p_body_sha256) ON CONFLICT DO NOTHING;
  IF e.normalized_fact IS DISTINCT FROM f THEN
   INSERT INTO private.affiliate_payment_fact_conflicts(inbox_id,normalized_fact,body_sha256) VALUES(e.id,f,p_body_sha256) ON CONFLICT DO NOTHING;
   UPDATE private.affiliate_payment_inbox SET state='conflict',reason_code='payment_fact_conflict',updated_at=now() WHERE id=e.id;
   FOR other IN SELECT id FROM public.payment_logs WHERE id IN (e.payment_id,candidate) AND environment=p_environment AND provider='dodo' LOOP
    INSERT INTO private.affiliate_commission_jobs(payment_id,state,reason_code) VALUES(other,'awaiting_evidence','payment_fact_conflict') ON CONFLICT(payment_id) DO UPDATE SET state='awaiting_evidence',reason_code='payment_fact_conflict',updated_at=now();
    SELECT * INTO p FROM public.payment_logs WHERE id=other;
    PERFORM private.hold_affiliate_payment_customer(p.user_id,p.environment);
   END LOOP;
   RETURN jsonb_build_object('result','conflict');
  END IF;
  IF e.state='conflict' THEN RETURN jsonb_build_object('result','conflict'); END IF;
 ELSE
  INSERT INTO private.affiliate_payment_inbox(environment,webhook_id,payment_id,normalized_fact) VALUES(p_environment,p_webhook_id,(SELECT id FROM public.payment_logs WHERE id=candidate),f) RETURNING * INTO e;
  INSERT INTO private.affiliate_payment_receipts(inbox_id,body_sha256) VALUES(e.id,p_body_sha256);
 END IF;
 SELECT * INTO p FROM public.payment_logs WHERE id=candidate FOR UPDATE;
 IF p.id IS NOT NULL THEN UPDATE private.affiliate_payment_inbox SET payment_id=coalesce(payment_id,p.id) WHERE id=e.id; END IF;
 SELECT * INTO prior FROM private.affiliate_payment_inbox x WHERE x.environment=p_environment AND x.id<>e.id AND x.state IN ('fulfilled','awaiting_evidence','fulfillment_pending','conflict')
   AND (x.payment_id=p.id OR x.normalized_fact->>'provider_payment_id'=f->>'provider_payment_id') ORDER BY x.received_at LIMIT 1 FOR UPDATE;
 IF FOUND AND (prior.state='conflict' OR prior.payment_id IS DISTINCT FROM p.id OR (prior.normalized_fact-'occurred_at') IS DISTINCT FROM (f-'occurred_at')) THEN
  INSERT INTO private.affiliate_payment_fact_conflicts(inbox_id,normalized_fact,body_sha256) VALUES(e.id,f,p_body_sha256) ON CONFLICT DO NOTHING;
  UPDATE private.affiliate_payment_inbox SET state='conflict',reason_code='payment_fact_conflict',updated_at=now() WHERE id IN (e.id,prior.id);
  FOR other IN SELECT id FROM public.payment_logs WHERE id IN (p.id,prior.payment_id) AND environment=p_environment AND provider='dodo' LOOP
   INSERT INTO private.affiliate_commission_jobs(payment_id,state,reason_code) VALUES(other,'awaiting_evidence','payment_fact_conflict') ON CONFLICT(payment_id) DO UPDATE SET state='awaiting_evidence',reason_code='payment_fact_conflict',updated_at=now();
   SELECT * INTO p FROM public.payment_logs WHERE id=other;
   PERFORM private.hold_affiliate_payment_customer(p.user_id,p.environment);
  END LOOP;
  RETURN jsonb_build_object('result','conflict');
 END IF;
 reason:=CASE
  WHEN p_environment<>'test_mode' THEN 'live_fact_manual_review'
  WHEN p.id IS NULL THEN 'payment_not_found'
  WHEN f->>'payload_type' IS DISTINCT FROM 'Payment' OR f->>'status' IS DISTINCT FROM 'succeeded' THEN 'invalid_payment_status'
  WHEN p.provider IS DISTINCT FROM 'dodo' OR p.environment IS DISTINCT FROM p_environment THEN 'payment_environment_mismatch'
  WHEN f->>'user_id' IS DISTINCT FROM p.user_id::text OR f->>'package_id' IS DISTINCT FROM p.package_id THEN 'payment_identity_mismatch'
  WHEN f->>'provider_payment_id' IS NULL OR (p.provider_payment_id IS NOT NULL AND p.provider_payment_id IS DISTINCT FROM f->>'provider_payment_id') THEN 'provider_payment_mismatch'
  WHEN p.provider_product_id IS NULL OR p.provider_checkout_session_id IS NULL OR f->>'checkout_session_id' IS DISTINCT FROM p.provider_checkout_session_id THEN 'checkout_session_mismatch'
  WHEN jsonb_typeof(f->'product_cart') IS DISTINCT FROM 'array' THEN 'product_cart_mismatch'
  WHEN jsonb_array_length(f->'product_cart')<>1 OR f#>>'{product_cart,0,product_id}' IS DISTINCT FROM p.provider_product_id OR f#>'{product_cart,0,quantity}' IS DISTINCT FROM '1'::jsonb THEN 'product_cart_mismatch'
  WHEN jsonb_typeof(f->'amount_minor') IS DISTINCT FROM 'number' OR (f->>'amount_minor') !~ '^[0-9]+$' THEN 'invalid_payment_amount'
  WHEN (f->>'amount_minor')::numeric NOT BETWEEN 1 AND 9007199254740991 THEN 'invalid_payment_amount'
  WHEN f->>'currency' IS DISTINCT FROM 'USD' THEN 'currency_manual_review'
 END;
 IF reason IS NOT NULL THEN
  UPDATE private.affiliate_payment_inbox SET state='reconciliation_required',reason_code=reason,updated_at=now() WHERE id=e.id;
  RETURN jsonb_build_object('result','reconciliation_required','reason_code',reason);
 END IF;
 amount:=(f->>'amount_minor')::bigint;
 BEGIN occurrence:=(f->>'occurred_at')::timestamptz; EXCEPTION WHEN OTHERS THEN occurrence:=NULL; END;
 IF occurrence<p.created_at OR occurrence>now()+interval '5 minutes' THEN occurrence:=NULL; END IF;
 IF p.provider_paid_at IS NOT NULL AND occurrence IS NOT NULL AND p.provider_paid_at IS DISTINCT FROM occurrence THEN
  UPDATE private.affiliate_payment_inbox SET state='conflict',reason_code='payment_fact_conflict',updated_at=now() WHERE id=e.id;
  INSERT INTO private.affiliate_commission_jobs(payment_id,state,reason_code) VALUES(p.id,'awaiting_evidence','payment_fact_conflict') ON CONFLICT(payment_id) DO UPDATE SET state='awaiting_evidence',reason_code='payment_fact_conflict',updated_at=now();
  PERFORM private.hold_affiliate_payment_customer(p.user_id,p.environment);
  RETURN jsonb_build_object('result','conflict');
 END IF;
 IF p.status='completed' AND (p.provider_amount IS DISTINCT FROM amount::numeric/100 OR p.provider_currency IS DISTINCT FROM 'USD') THEN
  UPDATE private.affiliate_payment_inbox SET state='reconciliation_required',reason_code='completed_amount_mismatch',updated_at=now() WHERE id=e.id;
  RETURN jsonb_build_object('result','reconciliation_required','reason_code','completed_amount_mismatch');
 END IF;
 was_fulfilled:=p.fulfillment_status='fulfilled';
 UPDATE public.payment_logs SET affiliate_fact_required=true,provider_paid_at=coalesce(provider_paid_at,occurrence) WHERE id=p.id;
 INSERT INTO private.affiliate_commission_jobs(payment_id) VALUES(p.id) ON CONFLICT DO NOTHING;
 UPDATE private.affiliate_payment_inbox SET state='fulfillment_pending',reason_code=NULL,updated_at=now() WHERE id=e.id;
 BEGIN
  completion:=public.complete_dodo_payment(p.id,p.user_id,p.package_id,f->>'provider_payment_id',p_webhook_id,amount::numeric/100,'USD',p_environment);
 EXCEPTION WHEN OTHERS THEN
  UPDATE private.affiliate_payment_inbox SET state='fulfillment_pending',reason_code='fulfillment_retry',updated_at=now() WHERE id=e.id;
  RETURN jsonb_build_object('result','retry','reason_code','fulfillment_retry');
 END;
 IF completion->>'result' IS DISTINCT FROM 'fulfilled' THEN
  UPDATE private.affiliate_payment_inbox SET state='reconciliation_required',reason_code='fulfillment_reconciliation',updated_at=now() WHERE id=e.id;
  RETURN jsonb_build_object('result','reconciliation_required','reason_code','fulfillment_reconciliation');
 END IF;
 SELECT * INTO job FROM private.affiliate_commission_jobs WHERE payment_id=p.id;
 IF job.state='awaiting_evidence' THEN
  UPDATE private.affiliate_payment_inbox SET state='awaiting_evidence',reason_code=job.reason_code,updated_at=now() WHERE id=e.id;
  IF job.reason_code IN ('payment_time_required','payment_ordering_review') THEN PERFORM private.hold_affiliate_payment_customer(p.user_id,p_environment); END IF;
  RETURN jsonb_build_object('result','awaiting_evidence','reason_code',job.reason_code);
 END IF;
 IF job.state='completed' THEN
  UPDATE private.affiliate_payment_inbox SET state='fulfilled',reason_code=NULL,updated_at=now() WHERE payment_id=p.id AND state='awaiting_evidence' AND reason_code IN ('payment_time_required','customer_payment_time_unknown','capture_eligibility_review');
 END IF;
 UPDATE private.affiliate_payment_inbox SET state='fulfilled',reason_code=CASE WHEN job.state='pending' THEN 'capture_retry' END,updated_at=now() WHERE id=e.id;
 RETURN jsonb_build_object('result',CASE WHEN was_fulfilled THEN 'already_processed' ELSE 'fulfilled' END,'commission_job_state',job.state);
END $$;
REVOKE ALL ON FUNCTION public.record_affiliate_payment_fact(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_affiliate_payment_fact(text,text,text,jsonb) TO service_role;

-- Narrowly retain the latest capture rules while changing every payment-time use.
DO $migration$
DECLARE definition text; anchor text;
BEGIN
 SELECT pg_get_functiondef('public.capture_affiliate_commission(uuid)'::regprocedure) INTO definition;
 anchor:=$anchor$  SELECT * INTO a FROM public.affiliate_attributions WHERE user_id=p.user_id;$anchor$;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected capture identity anchor missing'; END IF;
 definition:=replace(definition,anchor,$guard$  IF private.affiliate_payment_fact_blocked(p.id) THEN RETURN; END IF;
$guard$||anchor);
 definition:=replace(definition,'coalesce(p.credited_at,p.updated_at,p.created_at)','coalesce(p.provider_paid_at,p.credited_at,p.updated_at,p.created_at)');
 definition:=replace(definition,'coalesce(prior.credited_at,prior.updated_at,prior.created_at)','coalesce(prior.provider_paid_at,prior.credited_at,prior.updated_at,prior.created_at)');
 EXECUTE definition;
 SELECT pg_get_functiondef('private.affiliate_payment_has_unresolved_events(uuid)'::regprocedure) INTO definition;
 anchor:=$anchor$ SELECT EXISTS($anchor$;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected provider helper anchor missing'; END IF;
 definition:=replace(definition,anchor,$guard$ SELECT private.affiliate_payment_fact_blocked(p_payment_id) OR EXISTS($guard$);
 definition:=replace(definition,'coalesce(p.credited_at,p.created_at)','coalesce(p.provider_paid_at,p.credited_at,p.created_at)');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure) INTO definition;
 definition:=replace(definition,$old$WHERE partner_id=v_partner AND state='held'$old$,$new$WHERE partner_id=v_partner AND (state='held' OR private.affiliate_payment_has_unresolved_events(payment_id))$new$);
 definition:=replace(definition,$old$AND ac.state='held'$old$,$new$AND (ac.state='held' OR private.affiliate_payment_has_unresolved_events(ac.payment_id))$new$);
 definition:=replace(definition,$old$ac.state='verified'$old$,$new$(ac.state='verified' AND NOT private.affiliate_payment_has_unresolved_events(ac.payment_id))$new$);
 definition:=replace(definition,$old$lc.state='verified'$old$,$new$(lc.state='verified' AND NOT private.affiliate_payment_has_unresolved_events(lc.payment_id))$new$);
 anchor:=$anchor$    PERFORM public.capture_affiliate_commission(p.id) FROM public.payment_logs p WHERE p.status='completed' AND p.fulfillment_status='fulfilled' AND NOT EXISTS(SELECT 1 FROM public.affiliate_commissions existing_commission WHERE existing_commission.payment_id=p.id);$anchor$;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected recovery anchor missing'; END IF;
 definition:=replace(definition,anchor,$guard$    PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
    BEGIN
    PERFORM public.capture_affiliate_commission(p.id) FROM public.payment_logs p WHERE NOT p.affiliate_fact_required AND p.status='completed' AND p.fulfillment_status='fulfilled' AND NOT EXISTS(SELECT 1 FROM public.affiliate_commissions existing_commission WHERE existing_commission.payment_id=p.id);
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Legacy affiliate recovery deferred'; END;
    PERFORM public.record_affiliate_payment_fact(e.environment,e.webhook_id,(SELECT r.body_sha256 FROM private.affiliate_payment_receipts r WHERE r.inbox_id=e.id ORDER BY r.received_at,r.body_sha256 LIMIT 1),e.normalized_fact)
    FROM (SELECT id,environment,webhook_id,normalized_fact FROM private.affiliate_payment_inbox WHERE environment='test_mode' AND (state='fulfillment_pending' OR (state='reconciliation_required' AND reason_code IN ('payment_not_found','checkout_session_mismatch','fulfillment_reconciliation'))) ORDER BY updated_at,id LIMIT 100) e;
    PERFORM private.process_affiliate_commission_job(j.payment_id) FROM (SELECT job.payment_id FROM private.affiliate_commission_jobs job JOIN public.payment_logs payment ON payment.id=job.payment_id WHERE payment.status='completed' AND payment.fulfillment_status='fulfilled' AND (job.state='pending' OR (job.state='awaiting_evidence' AND job.reason_code NOT IN ('payment_fact_conflict','payment_ordering_review'))) ORDER BY job.updated_at,job.payment_id LIMIT 100) j;$guard$);
 anchor:=$anchor$  RETURN result;$anchor$;
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Expected finance result anchor missing'; END IF;
 definition:=replace(definition,anchor,$guard$  result:=result||jsonb_build_object('payment_jobs',CASE WHEN admin AND p_action<>'partner_overview' THEN coalesce((SELECT jsonb_agg(x) FROM (SELECT payment_id,state,reason_code,attempts,updated_at FROM private.affiliate_commission_jobs ORDER BY updated_at DESC,payment_id LIMIT 100) x),'[]'::jsonb) ELSE '[]'::jsonb END,
    'payment_fact_issues',CASE WHEN admin AND p_action<>'partner_overview' THEN coalesce((SELECT jsonb_agg(x) FROM (SELECT id,payment_id,webhook_id,state,reason_code,received_at FROM private.affiliate_payment_inbox WHERE state IN ('reconciliation_required','conflict','fulfillment_pending','awaiting_evidence') ORDER BY received_at DESC,id LIMIT 100) x),'[]'::jsonb) ELSE '[]'::jsonb END);
$guard$||anchor);
 EXECUTE definition;
END $migration$;
