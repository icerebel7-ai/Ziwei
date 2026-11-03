-- Enable restricted=true and seed reviewed Auth UUIDs atomically before exposing
-- production. No personal data is hardcoded; default is fail-closed.
CREATE TABLE private.affiliate_pilot_settings(id boolean PRIMARY KEY DEFAULT true CHECK(id),restricted boolean NOT NULL DEFAULT true);
INSERT INTO private.affiliate_pilot_settings(id) VALUES(true);
CREATE TABLE private.affiliate_pilot_members(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,enabled boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE private.affiliate_pilot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.affiliate_pilot_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_pilot_settings,private.affiliate_pilot_members FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON private.affiliate_pilot_settings,private.affiliate_pilot_members TO service_role;
CREATE FUNCTION private.affiliate_pilot_restricted() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce((SELECT restricted FROM private.affiliate_pilot_settings WHERE id),true) $$;
CREATE FUNCTION private.affiliate_pilot_user(u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT NOT private.affiliate_pilot_restricted() OR EXISTS(SELECT 1 FROM private.affiliate_pilot_members WHERE user_id=u AND enabled) $$;
CREATE FUNCTION private.affiliate_pilot_partner(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT NOT private.affiliate_pilot_restricted() OR EXISTS(SELECT 1 FROM public.affiliate_partners WHERE id=p AND private.affiliate_pilot_user(user_id)) $$;
CREATE FUNCTION private.affiliate_pilot_payment(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT NOT private.affiliate_pilot_restricted() OR EXISTS(SELECT 1 FROM public.payment_logs WHERE id=p AND provider='dodo' AND environment='test_mode' AND left(provider_payment_id,10)='pilot_sim_' AND (provider_checkout_session_id IS NULL OR left(provider_checkout_session_id,10)='pilot_sim_') AND private.affiliate_pilot_user(user_id)) $$;
CREATE FUNCTION private.affiliate_pilot_batch(b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT NOT private.affiliate_pilot_restricted() OR EXISTS(SELECT 1 FROM public.affiliate_batches WHERE id=b AND simulation AND private.affiliate_pilot_partner(partner_id)) $$;
REVOKE ALL ON FUNCTION private.affiliate_pilot_restricted(),private.affiliate_pilot_user(uuid),private.affiliate_pilot_partner(uuid),private.affiliate_pilot_payment(uuid),private.affiliate_pilot_batch(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_pilot_restricted(),private.affiliate_pilot_user(uuid),private.affiliate_pilot_partner(uuid),private.affiliate_pilot_payment(uuid),private.affiliate_pilot_batch(uuid) TO service_role;

CREATE FUNCTION private.guard_affiliate_pilot_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE allowed boolean:=false;
BEGIN
 IF NOT private.affiliate_pilot_restricted() THEN RETURN NEW; END IF;
 CASE TG_TABLE_NAME
 WHEN 'affiliate_partners' THEN allowed:=private.affiliate_pilot_user(NEW.user_id);
 WHEN 'affiliate_attributions' THEN allowed:=private.affiliate_pilot_user(NEW.user_id) AND private.affiliate_pilot_partner(NEW.partner_id);
 WHEN 'affiliate_commissions' THEN allowed:=NEW.environment='test_mode' AND private.affiliate_pilot_payment(NEW.payment_id) AND private.affiliate_pilot_partner(NEW.partner_id);
 WHEN 'affiliate_batches' THEN allowed:=NEW.simulation AND private.affiliate_pilot_partner(NEW.partner_id) AND private.affiliate_pilot_user(NEW.created_by);
 WHEN 'affiliate_ledger' THEN allowed:=private.affiliate_pilot_partner(NEW.partner_id) AND EXISTS(SELECT 1 FROM public.affiliate_commissions c WHERE c.id=NEW.commission_id AND c.partner_id=NEW.partner_id AND c.environment='test_mode' AND private.affiliate_pilot_payment(c.payment_id));
 WHEN 'affiliate_batch_items' THEN allowed:=private.affiliate_pilot_batch(NEW.batch_id) AND EXISTS(SELECT 1 FROM public.affiliate_ledger l JOIN public.affiliate_batches b ON b.id=NEW.batch_id WHERE l.id=NEW.ledger_id AND l.partner_id=b.partner_id AND l.currency=b.currency);
 WHEN 'affiliate_simulation_receipts' THEN allowed:=private.affiliate_pilot_batch(NEW.batch_id) AND private.affiliate_pilot_user(NEW.created_by);
 WHEN 'affiliate_rules' THEN allowed:=(NEW.partner_id IS NULL OR private.affiliate_pilot_partner(NEW.partner_id)) AND (NEW.created_by IS NULL OR private.affiliate_pilot_user(NEW.created_by));
 WHEN 'affiliate_candidates' THEN allowed:=private.affiliate_pilot_partner(NEW.partner_id);
 WHEN 'affiliate_signup_intents' THEN allowed:=private.affiliate_pilot_partner(NEW.partner_id) AND (NEW.consumed_by IS NULL OR private.affiliate_pilot_user(NEW.consumed_by));
 WHEN 'affiliate_commission_jobs' THEN allowed:=private.affiliate_pilot_payment(NEW.payment_id);
 WHEN 'affiliate_payment_inbox' THEN allowed:=NEW.environment='test_mode' AND private.affiliate_pilot_payment(NEW.payment_id);
 WHEN 'affiliate_provider_events' THEN allowed:=NEW.environment='test_mode' AND EXISTS(SELECT 1 FROM public.payment_logs p WHERE p.environment=NEW.environment AND p.provider_payment_id=NEW.provider_payment_id AND private.affiliate_pilot_payment(p.id));
 END CASE;
 IF NOT coalesce(allowed,false) THEN RAISE EXCEPTION 'Outside affiliate pilot scope' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_affiliate_pilot_write() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; s text; BEGIN
 FOREACH t IN ARRAY ARRAY['affiliate_partners','affiliate_attributions','affiliate_commissions','affiliate_batches','affiliate_ledger','affiliate_batch_items','affiliate_simulation_receipts','affiliate_rules','affiliate_provider_events','affiliate_candidates','affiliate_signup_intents','affiliate_commission_jobs','affiliate_payment_inbox'] LOOP
  s:=CASE WHEN t IN ('affiliate_candidates','affiliate_signup_intents','affiliate_commission_jobs','affiliate_payment_inbox') THEN 'private' ELSE 'public' END;
  EXECUTE format('CREATE TRIGGER affiliate_pilot_write BEFORE INSERT OR UPDATE ON %I.%I FOR EACH ROW EXECUTE FUNCTION private.guard_affiliate_pilot_write()',s,t);
 END LOOP;
END $$;

-- Existing implementations are patched rather than duplicated. Assert every
-- anchor, so a divergent schema fails the transaction instead of half-installing.
DO $migration$
DECLARE signature text; definition text;
BEGIN
 FOREACH signature IN ARRAY ARRAY['public.capture_affiliate_commission(uuid)','private.process_affiliate_commission_job(uuid)'] LOOP
  SELECT pg_get_functiondef(signature::regprocedure) INTO definition;
  IF position(E'\nBEGIN' IN definition)=0 THEN RAISE EXCEPTION 'Missing pilot anchor: %',signature; END IF;
  EXECUTE regexp_replace(definition,E'\nBEGIN',E'\nBEGIN\n IF NOT private.affiliate_pilot_payment(p_payment_id) THEN RETURN; END IF;');
 END LOOP;
 SELECT pg_get_functiondef('public.affiliate_payment_capture_trigger()'::regprocedure) INTO definition;
 IF position(E'\nBEGIN' IN definition)=0 THEN RAISE EXCEPTION 'Missing capture trigger anchor'; END IF;
 EXECUTE regexp_replace(definition,E'\nBEGIN',E'\nBEGIN\n IF NOT private.affiliate_pilot_payment(NEW.id) THEN RETURN NEW; END IF;');
END $migration$;

-- Whole-dataset assertion makes existing aggregate queries fail closed if the
-- pilot ever contains a foreign member or a live record; no partial totals leak.
CREATE FUNCTION private.assert_affiliate_pilot_dataset() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.affiliate_pilot_restricted() THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.affiliate_partners WHERE NOT private.affiliate_pilot_user(user_id))
 OR EXISTS(SELECT 1 FROM public.affiliate_attributions WHERE NOT private.affiliate_pilot_user(user_id) OR NOT private.affiliate_pilot_partner(partner_id))
 OR EXISTS(SELECT 1 FROM public.affiliate_commissions WHERE environment<>'test_mode' OR NOT private.affiliate_pilot_payment(payment_id) OR NOT private.affiliate_pilot_partner(partner_id))
 OR EXISTS(SELECT 1 FROM public.affiliate_batches WHERE NOT simulation OR NOT private.affiliate_pilot_partner(partner_id))
 OR EXISTS(SELECT 1 FROM public.affiliate_provider_events e WHERE environment<>'test_mode' OR NOT EXISTS(SELECT 1 FROM public.payment_logs p WHERE p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment AND private.affiliate_pilot_payment(p.id)))
 OR EXISTS(SELECT 1 FROM private.affiliate_payment_inbox WHERE environment<>'test_mode' OR NOT private.affiliate_pilot_payment(payment_id))
 OR EXISTS(SELECT 1 FROM private.affiliate_commission_jobs WHERE NOT private.affiliate_pilot_payment(payment_id)) THEN
  RAISE EXCEPTION 'Affiliate pilot dataset requires review' USING ERRCODE='42501';
 END IF;
END $$;
REVOKE ALL ON FUNCTION private.assert_affiliate_pilot_dataset() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.assert_affiliate_pilot_dataset() TO service_role;

ALTER FUNCTION public.affiliate_identity(uuid,text,jsonb) RENAME TO affiliate_identity_before_pilot;
ALTER FUNCTION public.affiliate_identity_before_pilot(uuid,text,jsonb) SET SCHEMA private;
CREATE FUNCTION public.affiliate_identity(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF private.affiliate_pilot_restricted() THEN
  IF p_actor_id IS NULL OR NOT private.affiliate_pilot_user(p_actor_id) OR p_action IN ('validate_candidate','prepare_signup','bind_signup') THEN RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501'; END IF;
  IF p_action='admin_upsert' AND NOT private.affiliate_pilot_user((p_payload->>'user_id')::uuid) THEN RAISE EXCEPTION 'Pilot target denied' USING ERRCODE='42501'; END IF;
  PERFORM private.assert_affiliate_pilot_dataset();
 END IF;
 RETURN private.affiliate_identity_before_pilot(p_actor_id,p_action,p_payload);
END $$;

ALTER FUNCTION public.affiliate_finance(uuid,text,jsonb) RENAME TO affiliate_finance_before_pilot;
ALTER FUNCTION public.affiliate_finance_before_pilot(uuid,text,jsonb) SET SCHEMA private;
CREATE FUNCTION public.affiliate_finance(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF private.affiliate_pilot_restricted() THEN
  IF p_actor_id IS NULL OR NOT private.affiliate_pilot_user(p_actor_id) OR p_action='sync_payments' THEN RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501'; END IF;
  IF p_payload ? 'partner_id' AND nullif(p_payload->>'partner_id','') IS NOT NULL AND NOT private.affiliate_pilot_partner((p_payload->>'partner_id')::uuid) THEN RAISE EXCEPTION 'Pilot partner denied' USING ERRCODE='42501'; END IF;
  IF p_payload ? 'payment_id' AND NOT private.affiliate_pilot_payment((p_payload->>'payment_id')::uuid) THEN RAISE EXCEPTION 'Pilot payment denied' USING ERRCODE='42501'; END IF;
  IF p_payload ? 'batch_id' AND NOT private.affiliate_pilot_batch((p_payload->>'batch_id')::uuid) THEN RAISE EXCEPTION 'Pilot batch denied' USING ERRCODE='42501'; END IF;
  IF p_payload ? 'event_id' AND NOT EXISTS(SELECT 1 FROM public.affiliate_provider_events e JOIN public.payment_logs p ON p.provider_payment_id=e.provider_payment_id AND p.environment=e.environment WHERE e.id=(p_payload->>'event_id')::uuid AND private.affiliate_pilot_payment(p.id)) THEN RAISE EXCEPTION 'Pilot event denied' USING ERRCODE='42501'; END IF;
  PERFORM private.assert_affiliate_pilot_dataset();
 END IF;
 RETURN private.affiliate_finance_before_pilot(p_actor_id,p_action,p_payload);
END $$;

ALTER FUNCTION public.affiliate_reports(uuid,text,jsonb) RENAME TO affiliate_reports_before_pilot;
ALTER FUNCTION public.affiliate_reports_before_pilot(uuid,text,jsonb) SET SCHEMA private;
CREATE FUNCTION public.affiliate_reports(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE search text; pattern text;
BEGIN
 IF private.affiliate_pilot_restricted() THEN
  IF p_actor_id IS NULL OR NOT private.affiliate_pilot_user(p_actor_id) THEN RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501'; END IF;
  IF p_action='admin_users' THEN
   IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor_id AND role='admin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
   IF jsonb_typeof(p_payload->'search') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Search required' USING ERRCODE='22023'; END IF;
   search:=trim(p_payload->>'search');
   IF length(search) NOT BETWEEN 3 AND 100 THEN RAISE EXCEPTION 'Invalid search' USING ERRCODE='22023'; END IF;
   pattern:='%'||replace(replace(replace(search,chr(92),chr(92)||chr(92)),'%',chr(92)||'%'),'_',chr(92)||'_')||'%';
   RETURN jsonb_build_object('users',coalesce((SELECT jsonb_agg(to_jsonb(u)) FROM (SELECT p.id,p.email,p.full_name FROM public.profiles p WHERE private.affiliate_pilot_user(p.id) AND (p.email ILIKE pattern ESCAPE chr(92) OR p.full_name ILIKE pattern ESCAPE chr(92) OR p.id::text ILIKE pattern ESCAPE chr(92)) ORDER BY lower(coalesce(p.email,'')),p.id LIMIT 20) u),'[]'::jsonb));
  END IF;
  IF p_action='batch_detail' AND NOT private.affiliate_pilot_batch((p_payload->>'batch_id')::uuid) THEN RAISE EXCEPTION 'Pilot batch denied' USING ERRCODE='42501'; END IF;
  PERFORM private.assert_affiliate_pilot_dataset();
 END IF;
 RETURN private.affiliate_reports_before_pilot(p_actor_id,p_action,p_payload);
END $$;

ALTER FUNCTION public.affiliate_receipts(uuid,text,jsonb) RENAME TO affiliate_receipts_before_pilot;
ALTER FUNCTION public.affiliate_receipts_before_pilot(uuid,text,jsonb) SET SCHEMA private;
CREATE FUNCTION public.affiliate_receipts(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF private.affiliate_pilot_restricted() THEN
  IF p_actor_id IS NULL OR NOT private.affiliate_pilot_user(p_actor_id) THEN RAISE EXCEPTION 'Pilot access denied' USING ERRCODE='42501'; END IF;
  IF p_payload ? 'batch_id' AND NOT private.affiliate_pilot_batch((p_payload->>'batch_id')::uuid) THEN RAISE EXCEPTION 'Pilot batch denied' USING ERRCODE='42501'; END IF;
  IF p_payload ? 'receipt_id' AND NOT EXISTS(SELECT 1 FROM public.affiliate_simulation_receipts r WHERE r.id=(p_payload->>'receipt_id')::uuid AND private.affiliate_pilot_batch(r.batch_id)) THEN RAISE EXCEPTION 'Pilot receipt denied' USING ERRCODE='42501'; END IF;
  PERFORM private.assert_affiliate_pilot_dataset();
 END IF;
 RETURN private.affiliate_receipts_before_pilot(p_actor_id,p_action,p_payload);
END $$;
REVOKE ALL ON FUNCTION public.affiliate_identity(uuid,text,jsonb),public.affiliate_finance(uuid,text,jsonb),public.affiliate_reports(uuid,text,jsonb),public.affiliate_receipts(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_identity(uuid,text,jsonb),public.affiliate_finance(uuid,text,jsonb),public.affiliate_reports(uuid,text,jsonb),public.affiliate_receipts(uuid,text,jsonb) TO service_role;
-- Original implementations are private and also retain only service-role EXECUTE.
REVOKE ALL ON FUNCTION private.affiliate_identity_before_pilot(uuid,text,jsonb),private.affiliate_finance_before_pilot(uuid,text,jsonb),private.affiliate_reports_before_pilot(uuid,text,jsonb),private.affiliate_receipts_before_pilot(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;

DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('private.consume_affiliate_intent(uuid,text)'::regprocedure) INTO definition;
 IF position(E'\nBEGIN' IN definition)=0 THEN RAISE EXCEPTION 'Missing attribution anchor'; END IF;
 EXECUTE regexp_replace(definition,E'\nBEGIN',E'\nBEGIN\n IF NOT private.affiliate_pilot_user(p_user_id) THEN RETURN jsonb_build_object(''bound'',false,''reason'',''pilot_unavailable''); END IF;');
 SELECT pg_get_functiondef('public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamp with time zone)'::regprocedure) INTO definition;
 IF position(E'\nBEGIN' IN definition)=0 THEN RAISE EXCEPTION 'Missing provider event anchor'; END IF;
 EXECUTE regexp_replace(definition,E'\nBEGIN',E'\nBEGIN\n IF private.affiliate_pilot_restricted() AND (p_environment IS DISTINCT FROM ''test_mode'' OR NOT EXISTS(SELECT 1 FROM public.payment_logs pp WHERE pp.provider_payment_id=p_provider_payment_id AND pp.environment=''test_mode'' AND private.affiliate_pilot_payment(pp.id))) THEN RETURN jsonb_build_object(''ignored'',true,''reason'',''outside_pilot''); END IF;');
 -- The pilot uses a dedicated signed simulation endpoint, never the fulfillment
 -- engine below: it can call complete_dodo_payment and issue spendable credits.
 SELECT pg_get_functiondef('public.record_affiliate_payment_fact(text,text,text,jsonb)'::regprocedure) INTO definition;
 IF position(E'\nBEGIN' IN definition)=0 THEN RAISE EXCEPTION 'Missing payment fact anchor'; END IF;
 EXECUTE regexp_replace(definition,E'\nBEGIN',E'\nBEGIN\n IF private.affiliate_pilot_restricted() THEN RAISE EXCEPTION ''Real fulfillment is disabled for affiliate pilot'' USING ERRCODE=''42501''; END IF;');
END $migration$;
-- Service-only helpers are not browser-callable. Keep the original own-row
-- policy only when unrestricted; revoked pilot members lose direct table reads.
DROP POLICY affiliate_partner_read_own ON public.affiliate_partners;
CREATE POLICY affiliate_partner_read_own ON public.affiliate_partners FOR SELECT TO authenticated
 USING (user_id=(SELECT auth.uid()) AND private.affiliate_pilot_user(user_id));
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.affiliate_pilot_user(uuid),private.affiliate_pilot_restricted() TO authenticated;
