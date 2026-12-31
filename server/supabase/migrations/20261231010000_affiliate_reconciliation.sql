BEGIN;
-- Explicit test-only appointments. No verifier is appointed by this migration.
CREATE TABLE private.affiliate_verifiers(actor_id uuid PRIMARY KEY REFERENCES public.profiles(id));
REVOKE ALL ON private.affiliate_verifiers FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.affiliate_verifiers TO service_role;

CREATE FUNCTION private.can_reconcile(actor uuid, target uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS (
   SELECT FROM private.affiliate_verifiers v
   JOIN public.profiles p ON p.id=v.actor_id AND p.role='admin'
   JOIN public.affiliate_batches b ON b.id=target AND b.simulation
   JOIN private.affiliate_batch_basis s ON s.batch_id=b.id
   JOIN private.affiliate_payout_checks c ON c.batch_id=b.id AND c.lookup_result='success'
   JOIN public.affiliate_partners ap ON ap.id=b.partner_id
   WHERE v.actor_id=actor AND b.status='paid_simulated'
     AND actor<>b.created_by AND actor<>s.approved_by AND actor<>ap.user_id
     AND NOT EXISTS (SELECT FROM public.affiliate_finance_audit a
       WHERE a.actor_id=actor AND a.action='batch_status' AND a.details->>'batch_id'=target::text)
 )
$$;
REVOKE ALL ON FUNCTION private.can_reconcile FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.can_reconcile TO service_role;

CREATE TABLE private.affiliate_reconciliations(
  batch_id uuid PRIMARY KEY REFERENCES public.affiliate_batches(id),
  channel_id text UNIQUE NOT NULL,
  receipt_id uuid UNIQUE NOT NULL REFERENCES public.affiliate_simulation_receipts(id),
  sha256 text NOT NULL,
  verifier uuid NOT NULL REFERENCES public.profiles(id),
  verified_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON private.affiliate_reconciliations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON private.affiliate_reconciliations TO service_role;

DO $migration$
DECLARE
  finance text:=pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
  overview text:='CASE WHEN p_action=''admin_overview'' THEN coalesce((SELECT to_jsonb(pc)';
  body text:=pg_get_functiondef('private.affiliate_receipts_before_pilot(uuid,text,jsonb)'::regprocedure);
  anchor text:='IF p_action IN (''reserve'',''list'') THEN';
BEGIN
  IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing receipt guard'; END IF;
  IF strpos(finance,overview)=0 THEN RAISE EXCEPTION 'Missing lookup overview'; END IF;
  EXECUTE replace(finance,overview,$view$
    CASE WHEN p_action='admin_overview' AND ab.status='paid_simulated' THEN
      jsonb_build_object('can_reconcile',private.can_reconcile(p_actor_id,ab.id),
        'reconciliation',(SELECT to_jsonb(r) FROM private.affiliate_reconciliations r WHERE r.batch_id=ab.id))
    ELSE '{}'::jsonb END || $view$||overview);
  EXECUTE replace(body,anchor,$guard$
    IF p_action='reconcile' THEN
      IF NOT private.can_reconcile(p_actor_id,(p_payload->>'batch_id')::uuid)
      THEN RAISE EXCEPTION 'Independent verifier required' USING ERRCODE='42501'; END IF;
      DECLARE
        channel text:=upper(btrim(p_payload->>'channel_id'));
        fact private.affiliate_reconciliations%ROWTYPE;
      BEGIN
        SELECT * INTO v_batch FROM public.affiliate_batches WHERE id=(p_payload->>'batch_id')::uuid FOR UPDATE;
        SELECT * INTO v_receipt FROM public.affiliate_simulation_receipts
          WHERE id=(p_payload->>'receipt_id')::uuid AND batch_id=v_batch.id AND status='ready';
        IF NOT FOUND OR v_receipt.created_by=p_actor_id
          OR jsonb_typeof(p_payload->'channel_id') IS DISTINCT FROM 'string'
          OR channel !~ '^[A-Z0-9][A-Z0-9._/-]{2,127}$' OR channel=upper(v_batch.id::text)
          OR p_payload->'amount_minor' IS DISTINCT FROM to_jsonb(v_batch.amount_minor)
          OR p_payload->'currency' IS DISTINCT FROM to_jsonb(v_batch.currency)
          OR p_payload->'receipt_reference' IS DISTINCT FROM to_jsonb(v_batch.receipt_reference)
          OR p_payload->'sha256' IS DISTINCT FROM to_jsonb(v_receipt.sha256)
        THEN RAISE EXCEPTION 'Receipt mismatch' USING ERRCODE='22023'; END IF;
        INSERT INTO private.affiliate_reconciliations(batch_id,channel_id,receipt_id,sha256,verifier)
          VALUES(v_batch.id,channel,v_receipt.id,v_receipt.sha256,p_actor_id)
          ON CONFLICT DO NOTHING RETURNING * INTO fact;
        IF FOUND THEN
          INSERT INTO public.affiliate_finance_audit(actor_id,action,details)
            VALUES(p_actor_id,'reconcile',to_jsonb(fact));
        ELSE
          SELECT * INTO fact FROM private.affiliate_reconciliations
            WHERE batch_id=v_batch.id AND channel_id=channel AND receipt_id=v_receipt.id AND verifier=p_actor_id;
          IF NOT FOUND THEN RAISE EXCEPTION 'Conflicting payment' USING ERRCODE='22023'; END IF;
        END IF;
        RETURN to_jsonb(fact);
      END;
    END IF;
  $guard$||anchor);
END $migration$;
COMMIT;
