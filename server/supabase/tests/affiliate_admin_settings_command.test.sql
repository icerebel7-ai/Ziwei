BEGIN;
DO $$
DECLARE
  actor uuid:=gen_random_uuid();
  target uuid:=gen_random_uuid();
  partner uuid;
  request uuid:=gen_random_uuid();
  action text;
  payload jsonb;
  result jsonb;
  draft jsonb:=jsonb_build_object('rate_bps',1234,'window_hours',720,'freeze_hours',720,'cycle_days',30,
    'minimum_minor',2000,'limit_minor',5000,'payout_enabled',false,'reason','Synthetic policy',
    'effective_at',to_char((now() AT TIME ZONE 'UTC')+interval '1 day','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  before_rules bigint;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data)
    VALUES(actor,actor||'@example.invalid','{}'),(target,target||'@example.invalid','{}');
  UPDATE public.profiles SET role='admin' WHERE id=actor;
  SELECT count(*) INTO before_rules FROM public.affiliate_rules;
  FOREACH action IN ARRAY ARRAY['admin_upsert','propose_policy','save_settings'] LOOP
    payload:=CASE action
      WHEN 'admin_upsert' THEN jsonb_build_object('user_id',target,'code','S'||left(target::text,8),'status','active')
      WHEN 'propose_policy' THEN draft||jsonb_build_object('partner_id',partner)
      ELSE '{"feePolicy":{"withdrawal":"company","bank":"partner","partner_transfer":"unconfirmed"}}'::jsonb
    END;
    result:=public.affiliate_admin_settings_command(actor,request,action,payload);
    IF result->>'category' IS DISTINCT FROM 'applied' THEN RAISE EXCEPTION 'Apply failed for %',action; END IF;
    result:=public.affiliate_admin_settings_command(actor,request,action,payload);
    IF result->>'category' IS DISTINCT FROM 'replayed' THEN RAISE EXCEPTION 'Replay failed for %',action; END IF;
    IF action='admin_upsert' THEN
      SELECT id INTO STRICT partner FROM public.affiliate_partners WHERE user_id=target;
    END IF;
  END LOOP;
  result:=public.affiliate_admin_settings_command(actor,request,'propose_policy',
    draft||jsonb_build_object('partner_id',partner,'rate_bps',999));
  IF result->>'code' IS DISTINCT FROM 'REQUEST_CONFLICT'
    OR (SELECT count(*) FROM public.affiliate_rules)<>before_rules
    OR (SELECT count(*) FROM private.affiliate_policies WHERE proposer=actor)<>1
    OR (SELECT count(*) FROM public.affiliate_finance_audit audit WHERE audit.actor_id=actor AND audit.action IN ('propose_policy','save_settings'))<>2 THEN
    RAISE EXCEPTION 'Replay or conflict changed finance';
  END IF;
  result:=public.affiliate_admin_settings_command(actor,gen_random_uuid(),'propose_policy',
    draft||jsonb_build_object('partner_id',NULL,'rate_bps',999));
  IF result->>'category' IS DISTINCT FROM 'applied'
    OR NOT EXISTS (SELECT 1 FROM private.affiliate_policies WHERE proposer=actor AND partner_id IS NULL AND rate_bps=999 AND reviewer IS NULL)
    OR NOT EXISTS (SELECT 1 FROM public.affiliate_finance_settings WHERE fee_policy=payload->'feePolicy') THEN
    RAISE EXCEPTION 'Global rule or fee draft missing';
  END IF;
  UPDATE public.profiles SET role='user' WHERE id=actor;
  BEGIN
    PERFORM public.affiliate_admin_settings_command(actor,request,'save_settings',payload);
    RAISE EXCEPTION 'Revoked actor replayed settings';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
ROLLBACK;
