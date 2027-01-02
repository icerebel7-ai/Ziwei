-- Preserve the pilot access guard and both provider event entry points.
DO $migration$
DECLARE
  definition text := pg_get_functiondef(
    'public.record_affiliate_provider_event_v2(text,text,text,text,text,bigint,text,timestamptz)'::regprocedure);
  original text := $old$      UPDATE public.affiliate_batches b SET status='unknown' WHERE b.id IN (SELECT batch_id FROM public.affiliate_ledger WHERE commission_id=v_commission.id) AND b.status IN ('draft','approved','submitted');$old$;
  replacement text := $new$      -- Recheck status under the batch row lock. A concurrent submission wins
      -- only if it already reserved the batch. Keep its original reference.
      WITH affected AS (
        UPDATE public.affiliate_batches b
        SET status=CASE WHEN b.status='submitted' THEN 'unknown' ELSE 'failed' END
        WHERE b.id IN (SELECT batch_id FROM public.affiliate_ledger WHERE commission_id=v_commission.id)
          AND b.status IN ('draft','approved','submitted')
        RETURNING b.id,b.status
      )
      UPDATE public.affiliate_ledger l SET batch_id=NULL
      FROM affected a WHERE a.status='failed' AND l.batch_id=a.id;$new$;
BEGIN
  IF position(original IN definition)=0 THEN
    RAISE EXCEPTION 'Missing provider batch hold operation';
  END IF;
  EXECUTE replace(definition,original,replacement);
END $migration$;
