BEGIN;
-- Also covers submitted batches created before the review snapshot existed.
CREATE TABLE private.affiliate_payout_checks (
  batch_id uuid PRIMARY KEY REFERENCES public.affiliate_batches(id),
  lookup_version integer NOT NULL,
  lookup_result text NOT NULL
);
REVOKE ALL ON private.affiliate_payout_checks FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON private.affiliate_payout_checks TO service_role;

DO $migration$
DECLARE
  finance text:=pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
  cmd text:=pg_get_functiondef('public.affiliate_batch_command(uuid,uuid,text,jsonb)'::regprocedure);
  anchor text:='IF next_status=''failed'' AND b.status IN (''submitted'',''unknown'') THEN v_evidence:=';
  retry text:='b.status=''unknown'' AND next_status IN (''paid_simulated'',''failed'')';
  overview text:='CASE WHEN p_action=''admin_overview'' THEN coalesce((SELECT to_jsonb(basis)';
  inputs text:='IF p_payload ? ''expected_digest'' THEN';
BEGIN
  IF strpos(finance,anchor)=0 OR strpos(finance,retry)=0 OR strpos(finance,overview)=0 OR strpos(cmd,inputs)=0
  THEN RAISE EXCEPTION 'Missing payout guard'; END IF;
  EXECUTE replace(cmd,inputs,$patch$
    IF p_payload ? 'lookup' THEN payload:=payload||jsonb_build_object('lookup',p_payload->'lookup'); END IF;
  $patch$||inputs);
  finance:=replace(finance,overview,$patch$
    CASE WHEN p_action='admin_overview' THEN coalesce((SELECT to_jsonb(pc)-'batch_id'
      FROM private.affiliate_payout_checks pc WHERE pc.batch_id=ab.id),'{}'::jsonb)
    ELSE '{}'::jsonb END || $patch$||overview);
  finance:=replace(finance,retry,'b.status=''unknown'' AND next_status IN (''unknown'',''paid_simulated'',''failed'')');
  EXECUTE replace(finance,anchor,$guard$
    IF b.status IN ('submitted','unknown') THEN
      DECLARE
        check_data jsonb:=p_payload->'lookup';
        verdict text:=check_data->>'result';
        proof text:=btrim(p_payload->>'receipt_reference');
        revision integer:=coalesce((SELECT pc.lookup_version FROM private.affiliate_payout_checks pc WHERE pc.batch_id=b.id),0);
      BEGIN
        -- Recording initial uncertainty can only lock an instruction.
        IF b.status='submitted' AND next_status='unknown' AND check_data IS NULL THEN
          verdict:='unknown';
        ELSE
          IF check_data->'reference' IS DISTINCT FROM to_jsonb(b.id)
            OR verdict IS NULL OR next_status IS DISTINCT FROM (CASE
              WHEN verdict IN ('unknown','processing','mismatch') THEN 'unknown'
              WHEN verdict='not_debited' THEN 'failed'
              WHEN verdict='success' THEN 'paid_simulated' ELSE 'invalid' END)
            OR (next_status<>'unknown' AND (
              check_data->'amount_minor' IS DISTINCT FROM to_jsonb(b.amount_minor)
              OR check_data->'currency' IS DISTINCT FROM to_jsonb(b.currency)
              OR jsonb_typeof(p_payload->'receipt_reference') IS DISTINCT FROM 'string'
              OR length(proof) NOT BETWEEN 3 AND 500 OR proof ~ '[[:cntrl:]]'
              OR proof=b.id::text))
          THEN RAISE EXCEPTION 'Invalid payout lookup or evidence' USING ERRCODE='22023'; END IF;
          IF check_data->'version' IS DISTINCT FROM to_jsonb(revision)
          THEN RAISE EXCEPTION 'Invalid batch transition'; END IF;
        END IF;
        INSERT INTO private.affiliate_payout_checks VALUES(b.id,revision+1,verdict)
        ON CONFLICT(batch_id) DO UPDATE SET lookup_version=excluded.lookup_version,lookup_result=excluded.lookup_result;
      END;
    END IF;
  $guard$||anchor);
END $migration$;
COMMIT;
