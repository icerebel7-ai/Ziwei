BEGIN;
-- No cutover date or historical backfill. Only pending signed orders need
-- original Auth evidence. Existing commission and receipt snapshots stay intact.
CREATE OR REPLACE FUNCTION private.payment_in_registration_window(customer uuid, paid timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT paid >= u.created_at AND paid < u.created_at + make_interval(hours=>coalesce(v.window_hours,720))
 FROM auth.users u LEFT JOIN public.affiliate_attributions a ON a.user_id=u.id
 LEFT JOIN LATERAL private.current_affiliate_policy(a.partner_id,paid) v ON true
 WHERE u.id=customer AND isfinite(u.created_at)
$$;

DO $migration$
DECLARE
 def text:=pg_get_functiondef('private.process_affiliate_commission_job(uuid)'::regprocedure);
 anchor text:='IF p.affiliate_fact_required AND NOT private.payment_in_registration_window';
BEGIN
 IF strpos(def,anchor)=0 THEN RAISE EXCEPTION 'Missing registration window guard'; END IF;
 EXECUTE replace(def,anchor,$guard$
 IF p.affiliate_fact_required
    AND EXISTS (SELECT FROM public.affiliate_attributions WHERE user_id=p.user_id)
    AND private.payment_in_registration_window(p.user_id,p.provider_paid_at) IS NULL
    AND NOT EXISTS (SELECT FROM public.affiliate_commissions WHERE payment_id=p.id) THEN
   UPDATE private.affiliate_commission_jobs SET state='awaiting_evidence',
     reason_code='registration_time_required',updated_at=now() WHERE payment_id=p.id;
   RETURN;
 END IF;
 $guard$||anchor);
END $migration$;

-- sync_payments can finish the job without a second webhook delivery.
CREATE FUNCTION private.clear_registration_review() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 UPDATE private.affiliate_payment_inbox SET state='fulfilled',reason_code=NULL,updated_at=now()
 WHERE payment_id=NEW.payment_id AND state='awaiting_evidence' AND reason_code='registration_time_required';
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.clear_registration_review() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER clear_registration_review AFTER UPDATE OF state ON private.affiliate_commission_jobs
 FOR EACH ROW WHEN (NEW.state='completed' AND OLD.state<>'completed')
 EXECUTE FUNCTION private.clear_registration_review();
COMMIT;
