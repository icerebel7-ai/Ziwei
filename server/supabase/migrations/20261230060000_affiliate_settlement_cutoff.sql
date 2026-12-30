BEGIN;
CREATE TABLE private.affiliate_batch_basis (
  batch_id uuid PRIMARY KEY REFERENCES public.affiliate_batches ON DELETE CASCADE,
  cutoff_at timestamptz NOT NULL,
  arrival_evidence text NOT NULL,
  minimum_minor bigint NOT NULL
);
REVOKE ALL ON private.affiliate_batch_basis FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON private.affiliate_batch_basis TO service_role;

-- Keep the existing partner lock, policy, cycle and transition checks.
DO $migration$
DECLARE
  finance text:=pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
  cmd text:=pg_get_functiondef('public.affiliate_batch_command(uuid,uuid,text,jsonb)'::regprocedure);
  start_at int:=strpos(finance,'IF EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE partner_id=v_partner');
  stop_at int:=strpos(finance,'policy:=private.current_affiliate_policy(v_partner,now());');
  reserve_at int:=strpos(finance,'UPDATE public.affiliate_ledger l SET batch_id=b.id');
  items_at int:=strpos(finance,'INSERT INTO public.affiliate_batch_items');
  call_sql text:=$s$PERFORM public.affiliate_finance(p_actor_id,p_action,payload-'expected_status'-'expected_amount_minor');$s$;
BEGIN
  IF NOT (start_at>0 AND stop_at>start_at AND reserve_at>stop_at AND items_at>reserve_at)
     OR strpos(cmd,call_sql)=0 THEN RAISE EXCEPTION 'Unexpected settlement implementation'; END IF;
  finance:=overlay(finance placing $s$
    INSERT INTO private.affiliate_batch_basis VALUES
      (b.id,cutoff,btrim(p_payload->>'arrival_evidence'),greatest(policy.minimum_minor,(p_payload->>'min_amount')::bigint));
    UPDATE public.affiliate_ledger SET batch_id=b.id WHERE id=ANY(entries) AND batch_id IS NULL;
    $s$ from reserve_at for items_at-reserve_at);
  finance:=overlay(finance placing $s$
    IF coalesce(p_payload->>'cutoff_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
       OR jsonb_typeof(p_payload->'arrival_evidence') IS DISTINCT FROM 'string'
       OR p_payload->>'arrival_evidence' ~ '[[:cntrl:]]'
       OR length(btrim(p_payload->>'arrival_evidence')) NOT BETWEEN 3 AND 500
       OR coalesce(p_payload->>'min_amount','') !~ '^[0-9]{1,16}$'
       OR (p_payload->>'min_amount')::bigint>9007199254740991
    THEN RAISE EXCEPTION 'Invalid settlement inputs' USING ERRCODE='22023'; END IF;
    cutoff:=(p_payload->>'cutoff_at')::timestamptz;
    IF cutoff>clock_timestamp() THEN RAISE EXCEPTION 'Future settlement cutoff' USING ERRCODE='22023'; END IF;
    IF EXISTS(SELECT FROM public.affiliate_batches WHERE partner_id=v_partner AND currency=v_currency
      AND simulation AND status IN ('draft','approved','submitted','unknown'))
    THEN RAISE EXCEPTION 'An open batch already exists'; END IF;
    -- A backdated cutoff cannot evade known reversals on mature orders.
    SELECT array_agg(q.id),coalesce(sum(q.delta_minor),0) INTO entries,amount FROM (
      SELECT l.id,l.delta_minor FROM public.affiliate_ledger l
      JOIN public.affiliate_commissions ac ON ac.id=l.commission_id
      WHERE l.partner_id=v_partner AND l.currency=v_currency AND l.batch_id IS NULL
        AND ac.mature_at<=cutoff AND l.available_at<=CASE WHEN l.delta_minor<0 THEN clock_timestamp() ELSE cutoff END
        AND ac.state='verified' AND NOT private.affiliate_payment_has_unresolved_events(ac.payment_id)
        AND ac.environment='test_mode' AND ac.simulation
      ORDER BY ac.id,l.id FOR UPDATE OF ac,l
    ) q;
    $s$ from start_at for stop_at-start_at);
  finance:=replace(finance,'DECLARE policy','DECLARE cutoff timestamptz; entries uuid[]; policy');
  finance:=replace(finance,$s$to_jsonb(ab)-'created_by'$s$,$s$(to_jsonb(ab)-'created_by') ||
    CASE WHEN p_action='admin_overview' THEN coalesce((SELECT to_jsonb(basis)-'batch_id'
      FROM private.affiliate_batch_basis basis WHERE batch_id=ab.id),'{}'::jsonb) ELSE '{}'::jsonb END$s$);
  cmd:=replace(cmd,$s$'min_amount',(p_payload->>'min_amount')::bigint$s$,
    $s$'cutoff_at',p_payload->'cutoff_at','arrival_evidence',p_payload->'arrival_evidence','min_amount',p_payload->'min_amount'$s$);
  cmd:=replace(cmd,'convert_to(payload::text', $s$convert_to((CASE WHEN p_action='create_batch' THEN p_payload ELSE payload END)::text$s$);
  cmd:=replace(cmd,call_sql,call_sql||$s$
      IF p_action='create_batch' THEN
        SELECT * INTO STRICT batch FROM public.affiliate_batches
          WHERE partner_id=target AND currency=payload->>'currency' AND simulation AND status='draft';
        result_data:=jsonb_build_object('batchId',batch.id,'amountMinor',batch.amount_minor::text);
      END IF;$s$);
  IF strpos(cmd,'arrival_evidence')=0 OR strpos(finance,'to_jsonb(basis)')=0 THEN
    RAISE EXCEPTION 'Missing settlement receipt or overview'; END IF;
  EXECUTE finance;
  EXECUTE cmd;
END $migration$;
COMMIT;
