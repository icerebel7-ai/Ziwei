-- Historical payment dates cannot be inferred from batch creation dates.
BEGIN;
ALTER TABLE public.affiliate_batches ADD COLUMN paid_at timestamptz;

DO $$
DECLARE
  def text := pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
  transition text := 'UPDATE public.affiliate_batches SET status=next_status,';
BEGIN
  IF strpos(def,transition)=0 THEN RAISE EXCEPTION 'Missing batch transition'; END IF;
  def := replace(def,transition,transition ||
    $sql$paid_at=CASE WHEN next_status='paid_simulated' THEN now() ELSE paid_at END,$sql$);
  -- Both displayed balances must use the same environment as create_batch.
  IF strpos(def,'WHERE l.currency=ac.currency AND')=0 OR strpos(def,'WHERE dl.currency=ac.currency AND')=0 THEN
    RAISE EXCEPTION 'Missing carry balance predicates';
  END IF;
  def := replace(def,'WHERE l.currency=ac.currency AND',
    $sql$WHERE l.currency=ac.currency AND lc.environment='test_mode' AND lc.simulation AND$sql$);
  def := replace(def,'WHERE dl.currency=ac.currency AND',
    $sql$JOIN public.affiliate_commissions dc ON dc.id=dl.commission_id
      WHERE dl.currency=ac.currency AND dc.environment='test_mode' AND dc.simulation AND$sql$);
  IF strpos(def,$sql$WHERE partner_id=v_partner AND (state='held'$sql$)=0 THEN
    RAISE EXCEPTION 'Missing batch hold predicate';
  END IF;
  def := replace(def,$sql$WHERE partner_id=v_partner AND (state='held'$sql$,
    $sql$WHERE partner_id=v_partner AND currency=v_currency AND environment='test_mode' AND (state='held'$sql$);
  EXECUTE def;
END $$;
COMMIT;
