-- Keep legacy verification immutable. Explicit corrections share its authorization,
-- canonical request receipt, row lock, gross/currency and fee checks.
DO $migration$
DECLARE
  def text:=pg_get_functiondef('public.affiliate_verify_net_command(uuid,uuid,jsonb)'::regprocedure);
  normalize text:='v_payload:=private.affiliate_verify_net_payload(p_payload);';
  guard text:='OR v_commission.net_minor IS NOT NULL';
  apply text:='v_result:=public.affiliate_finance(p_actor_id,''verify_net'',v_payload);';
BEGIN
  IF strpos(def,normalize)=0 OR strpos(def,guard)=0 OR strpos(def,apply)=0 THEN
    RAISE EXCEPTION 'Unexpected verification command';
  END IF;
  def:=replace(def,normalize,normalize||$sql$
  IF p_payload ? 'correction' THEN
    IF p_payload->'correction' IS DISTINCT FROM 'true'::jsonb
       OR p_payload->>'expected_state' IS DISTINCT FROM 'verified'
       OR NOT (p_payload ? 'expected_version') THEN
      RAISE EXCEPTION 'Expected verified revision required' USING ERRCODE='22023';
    END IF;
    v_payload:=v_payload||'{"correction":true}'::jsonb;
  END IF;
  $sql$);
  def:=replace(def,guard,$sql$OR (v_commission.net_minor IS NOT NULL AND NOT (v_payload ? 'correction'))$sql$);
  def:=replace(def,apply,$sql$
  IF v_payload ? 'correction' THEN
    DECLARE
      c public.affiliate_commissions%ROWTYPE:=v_commission;
      net bigint:=v_gross-v_tax-v_payment_fee-v_fx_fee;
      amount bigint:=round(net::numeric*(c.rule_snapshot->>'rate_bps')::integer/10000);
    BEGIN
      PERFORM 1 FROM public.affiliate_partners WHERE id=c.partner_id FOR UPDATE;
      IF c.simulation IS NOT TRUE OR c.commission_minor IS NULL OR c.reversed_minor<>0
         OR EXISTS(SELECT 1 FROM public.affiliate_ledger l WHERE l.commission_id=c.id
                   AND (l.batch_id IS NOT NULL OR l.kind='refund'))
         OR EXISTS(SELECT 1 FROM public.affiliate_provider_events e JOIN public.payment_logs p
                   ON p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment
                   WHERE p.id=c.payment_id AND NOT e.resolved AND e.event_type<>'refund.failed') THEN
        RETURN jsonb_build_object('requestId',p_request_id,'category','conflict','code','VERSION_CHANGED');
      END IF;
      UPDATE public.affiliate_commissions SET net_minor=net,commission_minor=amount,
        tax_minor=v_tax,payment_fee_minor=v_payment_fee,fx_fee_minor=v_fx_fee,
        evidence=v_payload->>'evidence' WHERE id=c.id;
      IF amount<>c.commission_minor THEN
        INSERT INTO public.affiliate_ledger(commission_id,partner_id,currency,delta_minor,kind,source_key,available_at)
        VALUES(c.id,c.partner_id,c.currency,amount-c.commission_minor,'commission',
               'fee-correction:'||c.review_version,c.mature_at);
      END IF;
      INSERT INTO public.affiliate_finance_audit(actor_id,action,details)
      VALUES(p_actor_id,'correct_net',jsonb_build_object('request_id',p_request_id,
        'payment_id',c.payment_id,'before',to_jsonb(c),'after',v_payload||
        jsonb_build_object('net_minor',net,'commission_minor',amount)));
      v_result:=public.affiliate_finance(p_actor_id,'admin_overview','{}');
    END;
  ELSE
  $sql$||apply||' END IF;');
  EXECUTE def;
END $migration$;
