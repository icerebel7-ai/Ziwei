BEGIN;
DO $migration$
DECLARE
  def text:=pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
  draft int:=strpos(def,'IF amount<policy.minimum_minor THEN');
  stop_at int:=strpos(def,'IF amount<=0 OR amount<coalesce');
  send text:=$s$IF NOT policy.payout_enabled THEN RAISE EXCEPTION 'Simulated submission disabled'; END IF;
      IF b.amount_minor>policy.limit_minor OR b.amount_minor<policy.minimum_minor
        THEN RAISE EXCEPTION 'Batch outside approved bounds'; END IF;$s$;
BEGIN
  IF draft=0 OR stop_at<=draft OR strpos(def,send)=0 THEN RAISE EXCEPTION 'Unexpected finance policy'; END IF;
  def:=overlay(def placing $s$PERFORM private.check_affiliate_batch(policy,amount,false,now(),
        (SELECT max(prev.created_at) FROM public.affiliate_batches prev WHERE prev.partner_id=v_partner
         AND prev.currency=v_currency AND prev.status='paid_simulated'));
    END IF;
    $s$ from draft for stop_at-draft);
  EXECUTE replace(def,send,'PERFORM private.check_affiliate_batch(policy,b.amount_minor,true,NULL,NULL);');
END $migration$;
COMMIT;
