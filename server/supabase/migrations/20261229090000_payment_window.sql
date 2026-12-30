-- Signed facts only. Preserve historical commissions and legacy pilot orders.
DO $fallback$
BEGIN
 IF to_regprocedure('private.payment_in_registration_window(uuid,timestamptz)') IS NULL THEN
 CREATE FUNCTION private.payment_in_registration_window(customer uuid, paid timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT paid >= created_at AND paid < created_at + interval '720 hours'
 FROM auth.users WHERE id=customer
$$;
 END IF;
END $fallback$;
REVOKE ALL ON FUNCTION private.payment_in_registration_window(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.payment_in_registration_window(uuid,timestamptz) TO service_role;

DO $migration$
DECLARE def text; anchor text;
BEGIN
 def:=pg_get_functiondef('public.capture_affiliate_commission(uuid)'::regprocedure);
 anchor:='IF private.affiliate_payment_fact_blocked(p.id) THEN RETURN; END IF;';
 IF strpos(def,anchor)=0 THEN RAISE EXCEPTION 'Missing capture guard'; END IF;
 EXECUTE replace(def,anchor,anchor||$guard$
  IF p.affiliate_fact_required AND private.payment_in_registration_window(p.user_id,p.provider_paid_at) IS NOT TRUE THEN RETURN; END IF;
$guard$);

 def:=pg_get_functiondef('private.process_affiliate_commission_job(uuid)'::regprocedure);
 anchor:='IF EXISTS(SELECT 1 FROM public.payment_logs other JOIN private.affiliate_commission_jobs oj';
 IF strpos(def,anchor)=0 THEN RAISE EXCEPTION 'Missing job guard'; END IF;
 EXECUTE replace(def,anchor,$guard$
 IF p.affiliate_fact_required AND NOT private.payment_in_registration_window(p.user_id,p.provider_paid_at) THEN
  UPDATE private.affiliate_commission_jobs SET state='completed',reason_code='outside_registration_window',updated_at=now() WHERE payment_id=p.id;
  RETURN;
 END IF;
 $guard$||anchor);

 def:=pg_get_functiondef('public.record_affiliate_payment_fact(text,text,text,jsonb)'::regprocedure);
 anchor:='WHEN f->>''currency'' IS DISTINCT FROM ''USD'' THEN ''currency_manual_review''';
 IF strpos(def,anchor)=0 THEN RAISE EXCEPTION 'Missing currency guard'; END IF;
 EXECUTE replace(def,anchor,anchor||$guard$
  WHEN p.currency IS DISTINCT FROM 'USD' OR p.amount*100 IS DISTINCT FROM (f->>'amount_minor')::numeric THEN 'payment_amount_mismatch'
 $guard$);
END $migration$;
