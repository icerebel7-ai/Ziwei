-- Keep failure diagnostics bounded to SQLSTATE, never SQLERRM or provider PII.
DO $migration$
DECLARE definition text;
 anchor text:=$anchor$  UPDATE private.affiliate_payment_inbox SET state='fulfillment_pending',reason_code='fulfillment_retry',updated_at=now() WHERE id=e.id;$anchor$;
BEGIN
 SELECT pg_get_functiondef('public.record_affiliate_payment_fact(text,text,text,jsonb)'::regprocedure) INTO definition;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'Expected exactly one fulfillment failure audit anchor';
 END IF;
 definition:=replace(definition,anchor,anchor||$audit$
  UPDATE private.affiliate_commission_jobs SET state='pending',reason_code='fulfillment_retry',last_error_code=SQLSTATE,updated_at=now() WHERE payment_id=p.id;$audit$);
 EXECUTE definition;
END $migration$;
