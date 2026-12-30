-- Registration policies pay the same rate for first and repeat purchases.
-- A delayed signed payment can change that label without repricing any order.
DO $migration$
DECLARE
 def text:=pg_get_functiondef('private.process_affiliate_commission_job(uuid)'::regprocedure);
 ordering text:='AND c.paid_at>p.provider_paid_at) THEN';
 capture text:='PERFORM public.capture_affiliate_commission(p.id);';
BEGIN
 IF strpos(def,ordering)=0 OR strpos(def,capture)=0 THEN
   RAISE EXCEPTION 'Missing payment ordering guard or capture';
 END IF;
 def:=replace(def,ordering,$guard$
   AND c.paid_at>p.provider_paid_at
   AND (NOT p.affiliate_fact_required OR c.rule_snapshot->>'mode' IS DISTINCT FROM 'registration')) THEN$guard$);
 EXECUTE replace(def,capture,capture||$labels$
  IF p.affiliate_fact_required AND EXISTS (
    SELECT 1 FROM public.affiliate_commissions
    WHERE payment_id=p.id AND rule_snapshot->>'mode'='registration'
  ) THEN
    -- Same transaction and customer lock as capture. Preserve rates, dates and ledger.
    WITH earliest AS (
      SELECT id FROM public.payment_logs
      WHERE user_id=p.user_id AND environment=p.environment AND status='completed'
      ORDER BY coalesce(provider_paid_at,credited_at,updated_at,created_at),id LIMIT 1
    )
    UPDATE public.affiliate_commissions c
    SET rule_snapshot=jsonb_set(c.rule_snapshot,'{first_order}',to_jsonb(c.payment_id=e.id))
    FROM public.payment_logs paid CROSS JOIN earliest e
    WHERE paid.id=c.payment_id AND paid.user_id=p.user_id AND paid.environment=p.environment
      AND c.rule_snapshot->>'mode'='registration'
      AND (c.rule_snapshot->>'first_order')::boolean IS DISTINCT FROM (c.payment_id=e.id);
  END IF;
 $labels$);
END $migration$;
