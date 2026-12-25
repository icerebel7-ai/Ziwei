-- Run only against Ziwei Staging. Fictional fixtures and all changes roll back.
BEGIN;
CREATE FUNCTION pg_temp.affiliate_test_fail_command_receipt() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.request_id::text=current_setting('affiliate_test.fail_request',true) THEN
    RAISE EXCEPTION 'forced command receipt failure';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER affiliate_test_fail_command_receipt
  BEFORE INSERT ON private.affiliate_command_executions
  FOR EACH ROW EXECUTE FUNCTION pg_temp.affiliate_test_fail_command_receipt();
DO $$
DECLARE
  admin_id uuid := gen_random_uuid();
  other_admin uuid := gen_random_uuid();
  partner_user uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  partner_id uuid := gen_random_uuid();
  payment1 uuid := gen_random_uuid();
  payment2 uuid := gen_random_uuid();
  payment3 uuid := gen_random_uuid();
  commission1 uuid;
  commission2 uuid;
  commission3 uuid;
  request1 uuid := gen_random_uuid();
  request2 uuid := gen_random_uuid();
  request3 uuid := gen_random_uuid();
  token text := substr(gen_random_uuid()::text, 1, 8);
  payload jsonb;
  r jsonb;
  ledger_before bigint;
  audit_before bigint;
  commands_before bigint;
BEGIN
  INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
    (admin_id, admin_id||'@example.invalid', now(), now(), '{}'),
    (other_admin, other_admin||'@example.invalid', now(), now(), '{}'),
    (partner_user, partner_user||'@example.invalid', now(), now(), '{}'),
    (customer, customer||'@example.invalid', now(), now(), '{}');
  UPDATE public.profiles SET role = 'admin' WHERE id IN (admin_id, other_admin);
  INSERT INTO public.affiliate_partners(id,user_id,code,status)
    VALUES(partner_id,partner_user,'CM_'||upper(token),'active');
  INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source)
    VALUES(customer,partner_id,'CM_'||upper(token),'link');
  INSERT INTO public.affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by)
    VALUES(partner_id,4000,4000,'lifetime',now()-interval '100 days',admin_id);
  INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
    VALUES
      (payment1,customer,'simulation',100,10,'completed','dodo','test_mode','USD','cm_pay1_'||token,100,'USD','fulfilled',now()-interval '40 days'),
      (payment2,customer,'simulation',100,10,'completed','dodo','test_mode','USD','cm_pay2_'||token,100,'USD','fulfilled',now()-interval '39 days'),
      (payment3,customer,'simulation',100,10,'completed','dodo','test_mode','USD','cm_pay3_'||token,100,'USD','fulfilled',now()-interval '38 days');
  SELECT c.id INTO commission1 FROM public.affiliate_commissions c WHERE c.payment_id=payment1;
  SELECT c.id INTO commission2 FROM public.affiliate_commissions c WHERE c.payment_id=payment2;
  SELECT c.id INTO commission3 FROM public.affiliate_commissions c WHERE c.payment_id=payment3;
  IF commission1 IS NULL OR commission2 IS NULL OR commission3 IS NULL THEN RAISE EXCEPTION 'fixture commissions missing'; END IF;

  payload := jsonb_build_object(
    'payment_id',payment1,
    'currency','usd',
    'gross_minor',10000,
    'tax_minor',0,
    'payment_fee_minor',1000,
    'fx_fee_minor',0,
    'evidence','  SIMULATED: command fixture  ',
    'simulation',true);

  r := public.affiliate_verify_net_command(admin_id,gen_random_uuid(),
    payload||jsonb_build_object('expected_state','held'));
  IF r->>'code' IS DISTINCT FROM 'VERSION_CHANGED'
    OR r->'data'->>'state' IS DISTINCT FROM 'pending_net'
    OR EXISTS(SELECT 1 FROM public.affiliate_ledger WHERE commission_id=commission1)
    OR EXISTS(SELECT 1 FROM private.affiliate_command_executions WHERE actor_id=admin_id) THEN
    RAISE EXCEPTION 'stale commission decision was not rejected without writes: %',r->>'code';
  END IF;

  r := public.affiliate_verify_net_command(admin_id,gen_random_uuid(),
    payload||jsonb_build_object('expected_version',gen_random_uuid()));
  IF r->>'code' IS DISTINCT FROM 'VERSION_CHANGED' THEN
    RAISE EXCEPTION 'mismatched commission version was not rejected';
  END IF;

  -- A changed review can retain the same visible state. Its prior version
  -- must still be stale, even if the original state is restored.
  DECLARE
    old_version uuid;
    stale_request uuid:=gen_random_uuid();
  BEGIN
    SELECT review_version INTO old_version FROM public.affiliate_commissions WHERE id=commission1;
    UPDATE public.affiliate_commissions SET evidence='Simulated review change' WHERE id=commission1;
    UPDATE public.affiliate_commissions SET evidence=NULL WHERE id=commission1;
    FOR attempt IN 1..2 LOOP
      r := public.affiliate_verify_net_command(admin_id,stale_request,
        payload||jsonb_build_object('expected_version',old_version));
      IF r->>'code' IS DISTINCT FROM 'VERSION_CHANGED' THEN
        RAISE EXCEPTION 'Review revision became valid again';
      END IF;
    END LOOP;
  END;

  r := public.affiliate_verify_net_command(admin_id,request1,payload);
  IF r->>'category' IS DISTINCT FROM 'applied' OR r->>'code' IS DISTINCT FROM 'NET_VERIFIED' OR r->>'requestId' IS DISTINCT FROM request1::text THEN
    RAISE EXCEPTION 'first command did not return an applied envelope: %',r;
  END IF;
  IF (SELECT c.net_minor FROM public.affiliate_commissions c WHERE c.id=commission1)<>9000
    OR (SELECT c.commission_minor FROM public.affiliate_commissions c WHERE c.id=commission1)<>3600 THEN
    RAISE EXCEPTION 'first command did not apply the existing net verification';
  END IF;
  IF (SELECT count(*) FROM public.affiliate_ledger l WHERE l.commission_id=commission1 AND l.kind='commission')<>1
    OR (SELECT count(*) FROM private.affiliate_command_executions e WHERE e.actor_id=admin_id AND e.request_id=request1)<>1 THEN
    RAISE EXCEPTION 'first command did not leave one ledger row and one command receipt';
  END IF;

  SELECT count(*) INTO ledger_before FROM public.affiliate_ledger WHERE commission_id=commission1;
  SELECT count(*) INTO audit_before FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='verify_net';
  SELECT count(*) INTO commands_before FROM private.affiliate_command_executions WHERE actor_id=admin_id;

  -- Same actor, command and request id, same normalized parameters: original result, no second write.
  r := public.affiliate_verify_net_command(admin_id,request1,payload||jsonb_build_object('evidence','SIMULATED: command fixture'));
  IF r->>'category' IS DISTINCT FROM 'replayed' OR r->>'code' IS DISTINCT FROM 'NET_VERIFIED' THEN
    RAISE EXCEPTION 'same request was not replayed: %',r;
  END IF;
  IF (SELECT count(*) FROM public.affiliate_ledger WHERE commission_id=commission1)<>ledger_before
    OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='verify_net')<>audit_before
    OR (SELECT count(*) FROM private.affiliate_command_executions WHERE actor_id=admin_id)<>commands_before
    OR (SELECT c.net_minor FROM public.affiliate_commissions c WHERE c.id=commission1)<>9000 THEN
    RAISE EXCEPTION 'replay changed ledger, audit, command or amount';
  END IF;

  -- Same request id with another parameter: conflict, still zero additional changes.
  r := public.affiliate_verify_net_command(admin_id,request1,payload||jsonb_build_object('tax_minor',100));
  IF r->>'category' IS DISTINCT FROM 'conflict' OR r->>'code' IS DISTINCT FROM 'REQUEST_CONFLICT' THEN
    RAISE EXCEPTION 'same request with different parameters was not rejected: %',r;
  END IF;
  IF (SELECT count(*) FROM private.affiliate_command_executions WHERE actor_id=admin_id)<>commands_before
    OR (SELECT count(*) FROM public.affiliate_ledger WHERE commission_id=commission1)<>ledger_before
    OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='verify_net')<>audit_before THEN
    RAISE EXCEPTION 'conflict changed finance or command state';
  END IF;

  -- Business validation returns field-level reasons and leaves no terminal receipt.
  r := public.affiliate_verify_net_command(admin_id,request2,payload||jsonb_build_object('payment_id',payment3,'gross_minor',9999));
  IF r->>'category' IS DISTINCT FROM 'invalid' OR r->>'code' IS DISTINCT FROM 'INVALID_INPUT'
    OR r#>>'{fieldErrors,gross_minor}' IS DISTINCT FROM 'GROSS_MISMATCH' THEN
    RAISE EXCEPTION 'gross mismatch did not return a field-level invalid result: %',r;
  END IF;
  r := public.affiliate_verify_net_command(admin_id,request2,payload||jsonb_build_object('payment_id',payment3,'tax_minor',12000));
  IF r->>'category' IS DISTINCT FROM 'invalid'
    OR r#>>'{fieldErrors,tax_minor}' IS DISTINCT FROM 'FEES_EXCEED_GROSS' THEN
    RAISE EXCEPTION 'excess fees did not return a field-level invalid result: %',r;
  END IF;
  IF EXISTS(SELECT 1 FROM private.affiliate_command_executions WHERE actor_id=admin_id AND request_id=request2)
    OR (SELECT c.net_minor FROM public.affiliate_commissions c WHERE c.id=commission3) IS NOT NULL
    OR EXISTS(SELECT 1 FROM public.affiliate_ledger l WHERE l.commission_id=commission3)
    OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='verify_net')<>audit_before THEN
    RAISE EXCEPTION 'failed command became replayable or wrote audit';
  END IF;

  -- The same request id under another authenticated operator is a separate scope.
  r := public.affiliate_verify_net_command(other_admin,request1,payload||jsonb_build_object('payment_id',payment2));
  IF r->>'category' IS DISTINCT FROM 'applied'
    OR (SELECT count(*) FROM private.affiliate_command_executions WHERE request_id=request1)<>2
    OR (SELECT count(*) FROM private.affiliate_command_executions e WHERE e.actor_id=other_admin AND e.request_id=request1)<>1 THEN
    RAISE EXCEPTION 'cross-actor replay scope was wrong: %',r;
  END IF;

  -- A failure after the finance mutation has run must roll back the commission,
  -- ledger and audit together with the missing command receipt.
  PERFORM set_config('affiliate_test.fail_request',request3::text,true);
  BEGIN
    PERFORM public.affiliate_verify_net_command(admin_id,request3,payload||jsonb_build_object('payment_id',payment3));
    RAISE EXCEPTION 'forced receipt failure was not raised';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='forced receipt failure was not raised' THEN RAISE; END IF;
  END;
  PERFORM set_config('affiliate_test.fail_request','',true);
  IF EXISTS(SELECT 1 FROM private.affiliate_command_executions WHERE actor_id=admin_id AND request_id=request3)
    OR (SELECT c.net_minor FROM public.affiliate_commissions c WHERE c.id=commission3) IS NOT NULL
    OR EXISTS(SELECT 1 FROM public.affiliate_ledger l WHERE l.commission_id=commission3)
    OR (SELECT count(*) FROM public.affiliate_finance_audit WHERE actor_id=admin_id AND action='verify_net')<>audit_before THEN
    RAISE EXCEPTION 'post-finance failure left partial command changes';
  END IF;

  IF has_function_privilege('authenticated','public.affiliate_verify_net_command(uuid,uuid,jsonb)','EXECUTE')
    OR has_table_privilege('authenticated','private.affiliate_command_executions','SELECT')
    OR has_function_privilege('anon','public.affiliate_verify_net_command(uuid,uuid,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'browser roles can execute or read a command receipt';
  END IF;

  -- A revoked operator cannot read a stored result through replay.
  UPDATE public.profiles SET role='user' WHERE id=admin_id;
  BEGIN
    PERFORM public.affiliate_verify_net_command(admin_id,request1,payload||jsonb_build_object('evidence','SIMULATED: command fixture'));
    RAISE EXCEPTION 'revoked admin replayed a stored result';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  RAISE NOTICE 'affiliate command verify_net tests passed';
END $$;
ROLLBACK;
