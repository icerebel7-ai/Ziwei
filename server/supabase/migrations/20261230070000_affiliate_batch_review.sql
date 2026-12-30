BEGIN;
-- The invoker-side unresolved-event check now consults #16 overlap facts.
GRANT SELECT (payment_id,refunds,disputes) ON private.order_losses TO service_role;

-- Synthetic accounts only. No banking details or live transfers.
ALTER TABLE public.affiliate_partners ADD COLUMN simulation_account_version integer NOT NULL DEFAULT 1;
ALTER TABLE private.affiliate_batch_basis
  ADD COLUMN review jsonb,
  ADD COLUMN review_digest text,
  ADD COLUMN approved_by uuid,
  ADD COLUMN approved_at timestamptz,
  ADD COLUMN returned_by uuid,
  ADD COLUMN return_reason text;
GRANT UPDATE ON private.affiliate_batch_basis TO service_role;

-- A missing reservation, extra ledger line or unresolved fact yields no valid snapshot.
CREATE FUNCTION private.batch_review_snapshot(target uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' SET timezone='UTC' AS $$
 SELECT jsonb_build_object('id',b.id,'creator',b.created_by,'partner',b.partner_id,
   'currency',b.currency,'amount',b.amount_minor,'policy',b.policy_id,
   'account_version',p.simulation_account_version,'cutoff',s.cutoff_at,
   'minimum',s.minimum_minor,'deposit',s.arrival_evidence,
   'items',jsonb_agg(jsonb_build_object('ledger',l.id,'payment',c.payment_id,
     'delta',l.delta_minor,'kind',l.kind,'evidence',c.evidence) ORDER BY l.id))
 FROM public.affiliate_batches b
 JOIN public.affiliate_partners p ON p.id=b.partner_id
 JOIN private.affiliate_batch_basis s ON s.batch_id=b.id
 JOIN public.affiliate_batch_items i ON i.batch_id=b.id
 JOIN public.affiliate_ledger l ON l.id=i.ledger_id
 JOIN public.affiliate_commissions c ON c.id=l.commission_id
 WHERE b.id=target AND b.simulation
 GROUP BY b.id,p.id,s.batch_id
 HAVING sum(l.delta_minor)=b.amount_minor
   AND count(*)=(SELECT count(*) FROM public.affiliate_ledger WHERE batch_id=target)
   AND bool_and(l.batch_id IS NOT DISTINCT FROM b.id AND l.partner_id=b.partner_id
     AND l.currency=b.currency AND c.partner_id=b.partner_id AND c.currency=b.currency
     AND c.state='verified' AND c.simulation AND c.environment='test_mode'
     AND NOT private.affiliate_payment_has_unresolved_events(c.payment_id))
$$;
REVOKE ALL ON FUNCTION private.batch_review_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.batch_review_snapshot(uuid) TO service_role;

DO $migration$
DECLARE
  finance text:=pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
  cmd text:=pg_get_functiondef('public.affiliate_batch_command(uuid,uuid,text,jsonb)'::regprocedure);
  transition text:='IF next_status=''failed'' AND b.status IN';
  items text:='SELECT b.id,l.id FROM public.affiliate_ledger l WHERE l.batch_id=b.id;';
  payload_anchor text:='''expected_amount_minor'',(p_payload->>''expected_amount_minor'')::bigint);';
BEGIN
  IF strpos(finance,transition)=0 OR strpos(finance,items)=0 OR strpos(cmd,payload_anchor)=0
    OR strpos(finance,'to_jsonb(basis)')=0 THEN RAISE EXCEPTION 'Missing batch guard'; END IF;
  finance:=replace(finance,items,items||$save$
    UPDATE private.affiliate_batch_basis SET review=private.batch_review_snapshot(b.id) WHERE batch_id=b.id;
    UPDATE private.affiliate_batch_basis SET review_digest=encode(sha256(convert_to(review::text,'UTF8')),'hex')
      WHERE batch_id=b.id AND review IS NOT NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invalid batch composition'; END IF;
  $save$);
  finance:=replace(finance,transition,$guard$
    IF b.status IN ('draft','approved') THEN
      IF next_status IN ('approved','failed') AND b.created_by=p_actor_id
      THEN RAISE EXCEPTION 'Independent reviewer required' USING ERRCODE='42501'; END IF;
      IF next_status='failed' THEN
        IF jsonb_typeof(p_payload->'receipt_reference') IS DISTINCT FROM 'string'
          OR length(btrim(coalesce(p_payload->>'receipt_reference',''))) NOT BETWEEN 3 AND 500
          OR p_payload->>'receipt_reference' ~ '[[:cntrl:]]'
        THEN RAISE EXCEPTION 'Return reason required' USING ERRCODE='22023'; END IF;
      END IF;
      -- Old batches without a snapshot may only be returned for re-creation.
      IF NOT EXISTS(SELECT FROM private.affiliate_batch_basis s WHERE s.batch_id=b.id
        AND s.review_digest=p_payload->>'expected_digest'
        AND (next_status='failed' OR (s.review=private.batch_review_snapshot(b.id)
          AND s.review_digest=encode(sha256(convert_to(s.review::text,'UTF8')),'hex')))
        AND (next_status<>'submitted' OR (s.approved_by<>b.created_by AND s.approved_at IS NOT NULL)))
        AND NOT (next_status='failed' AND NOT EXISTS(SELECT FROM private.affiliate_batch_basis
          WHERE batch_id=b.id AND review IS NOT NULL))
      THEN RAISE EXCEPTION 'Invalid batch transition'; END IF;
      IF next_status='approved' THEN
        UPDATE private.affiliate_batch_basis SET approved_by=p_actor_id,approved_at=clock_timestamp() WHERE batch_id=b.id;
      ELSIF next_status='failed' THEN
        IF p_payload->'change_account'='true'::jsonb THEN
          UPDATE public.affiliate_partners SET simulation_account_version=simulation_account_version+1
            WHERE id=b.partner_id;
        END IF;
        UPDATE private.affiliate_batch_basis SET returned_by=p_actor_id,return_reason=btrim(p_payload->>'receipt_reference')
          WHERE batch_id=b.id;
      END IF;
    END IF;
    $guard$||transition);
  -- Keep return reasons out of partner-visible receipts.
  finance:=replace(finance,'IF next_status=''failed'' THEN v_evidence:=',
    'IF next_status=''failed'' AND b.status IN (''submitted'',''unknown'') THEN v_evidence:=');
  -- Preserve old request fingerprints when neither new field was supplied.
  cmd:=replace(cmd,payload_anchor,payload_anchor||$extra$
      IF jsonb_typeof(p_payload->'receipt_reference') NOT IN ('null','string')
        OR jsonb_typeof(p_payload->'change_account')<>'boolean'
      THEN RAISE EXCEPTION 'Invalid review inputs' USING ERRCODE='22023'; END IF;
      IF p_payload ? 'expected_digest' THEN
        payload:=payload||jsonb_build_object('expected_digest',p_payload->'expected_digest');
      END IF;
      IF p_payload ? 'change_account' THEN
        payload:=payload||jsonb_build_object('change_account',p_payload->'change_account');
      END IF;
  $extra$);
  EXECUTE finance;
  EXECUTE cmd;
END $migration$;
COMMIT;
