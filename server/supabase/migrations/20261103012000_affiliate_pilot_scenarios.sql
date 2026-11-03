-- Explicit fictional fixtures. Existing operator accounts are never customers.
CREATE TABLE private.affiliate_pilot_scenarios (
 actor_id uuid NOT NULL REFERENCES public.profiles(id), request_id uuid NOT NULL,
 partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id),
 customer_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id),
 payment_id uuid NOT NULL UNIQUE REFERENCES public.payment_logs(id),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(), matured_at timestamptz,
 PRIMARY KEY(actor_id,request_id)
);
ALTER TABLE private.affiliate_pilot_scenarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_pilot_scenarios FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON private.affiliate_pilot_scenarios TO service_role;
CREATE FUNCTION public.affiliate_pilot_create_scenario(p_actor_id uuid,p_partner_id uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE fixture private.affiliate_pilot_scenarios%ROWTYPE; partner public.affiliate_partners%ROWTYPE; customer uuid:=gen_random_uuid(); payment uuid:=gen_random_uuid();
BEGIN
 IF NOT private.affiliate_pilot_restricted() OR NOT EXISTS(SELECT 1 FROM private.affiliate_pilot_members m JOIN public.profiles p ON p.id=m.user_id WHERE m.user_id=p_actor_id AND m.enabled AND p.role='admin') THEN RAISE EXCEPTION 'Pilot administrator required' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Request ID required' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('pilot-scenario:'||p_actor_id||':'||p_request_id,0));
 SELECT * INTO partner FROM public.affiliate_partners WHERE id=p_partner_id AND status='active' AND private.affiliate_pilot_user(user_id) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active pilot partner required' USING ERRCODE='42501'; END IF;
 SELECT * INTO fixture FROM private.affiliate_pilot_scenarios WHERE actor_id=p_actor_id AND request_id=p_request_id;
 IF FOUND THEN
  IF fixture.partner_id<>p_partner_id THEN RAISE EXCEPTION 'Request target conflict' USING ERRCODE='22023'; END IF;
 ELSE
  -- No password, identity or verified email; banned permanently. No login or email is sent.
  INSERT INTO auth.users(id,email,created_at,updated_at,banned_until,raw_user_meta_data)
  VALUES(customer,'affiliate-fixture-'||customer||'@example.invalid',now(),now(),'infinity','{"affiliate_pilot_fixture":true}');
  INSERT INTO private.affiliate_pilot_members(user_id) VALUES(customer);
  INSERT INTO public.affiliate_attributions(user_id,partner_id,code_snapshot,source) VALUES(customer,partner.id,partner.code,'manual');
  INSERT INTO public.payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status,provider_payment_id)
  VALUES(payment,customer,'pilot-simulation',100,0,'dodo','test_mode','USD','pending','pending','pilot_sim_'||payment);
  INSERT INTO private.affiliate_pilot_scenarios(actor_id,request_id,partner_id,customer_id,payment_id)
  VALUES(p_actor_id,p_request_id,partner.id,customer,payment) RETURNING * INTO fixture;
  INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,'pilot_scenario_created',jsonb_build_object('payment_id',payment,'partner_id',partner.id,'simulation',true));
 END IF;
 RETURN jsonb_build_object('payment_id',fixture.payment_id,'partner_id',fixture.partner_id,'occurred_at',fixture.occurred_at,'simulation',true,'credits_granted',false);
END $$;
CREATE FUNCTION public.affiliate_pilot_mature(p_actor_id uuid,p_payment_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE fixture private.affiliate_pilot_scenarios%ROWTYPE; commission public.affiliate_commissions%ROWTYPE;
BEGIN
 IF NOT private.affiliate_pilot_restricted() OR NOT EXISTS(SELECT 1 FROM private.affiliate_pilot_members m JOIN public.profiles p ON p.id=m.user_id WHERE m.user_id=p_actor_id AND m.enabled AND p.role='admin') THEN RAISE EXCEPTION 'Pilot administrator required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('affiliate-provider-reconciliation',0));
 SELECT * INTO fixture FROM private.affiliate_pilot_scenarios WHERE payment_id=p_payment_id FOR UPDATE;
 IF NOT FOUND OR NOT private.affiliate_pilot_payment(p_payment_id) OR NOT private.affiliate_pilot_partner(fixture.partner_id) THEN RAISE EXCEPTION 'Fictional scenario required' USING ERRCODE='42501'; END IF;
 SELECT * INTO commission FROM public.affiliate_commissions WHERE payment_id=p_payment_id FOR UPDATE;
 IF NOT FOUND OR commission.state<>'verified' OR NOT commission.simulation OR commission.environment<>'test_mode' THEN RAISE EXCEPTION 'Verify simulated net first' USING ERRCODE='22023'; END IF;
 IF fixture.matured_at IS NULL THEN
  IF EXISTS(SELECT 1 FROM public.affiliate_ledger WHERE commission_id=commission.id AND batch_id IS NOT NULL) THEN RAISE EXCEPTION 'Already batched' USING ERRCODE='22023'; END IF;
  UPDATE public.affiliate_commissions SET mature_at=now(),rule_snapshot=rule_snapshot||jsonb_build_object('pilot_simulated_maturity',true,'original_mature_at',commission.mature_at) WHERE id=commission.id;
  UPDATE public.affiliate_ledger SET available_at=now() WHERE commission_id=commission.id AND kind='commission' AND batch_id IS NULL;
  UPDATE private.affiliate_pilot_scenarios SET matured_at=now() WHERE payment_id=p_payment_id;
  INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,'pilot_simulated_maturity',jsonb_build_object('payment_id',p_payment_id,'original_mature_at',commission.mature_at,'simulation',true));
 END IF;
 RETURN jsonb_build_object('simulation',true,'payment_id',p_payment_id,'matured',true);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_pilot_create_scenario(uuid,uuid,uuid),public.affiliate_pilot_mature(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_pilot_create_scenario(uuid,uuid,uuid),public.affiliate_pilot_mature(uuid,uuid) TO service_role;
