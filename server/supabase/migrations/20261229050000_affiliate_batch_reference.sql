-- The simulation reserves the batch UUID itself. Capture it in the command
-- receipt while holding the batch row lock, never from a caller's receipt text.
DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.affiliate_batch_command(uuid,uuid,text,jsonb)'::regprocedure);
  anchor text := '  INSERT INTO private.affiliate_command_executions';
BEGIN
  IF position(anchor IN definition)=0 THEN
    RAISE EXCEPTION 'Missing batch command receipt';
  END IF;
  EXECUTE replace(definition,anchor,$reference$
  IF p_action='batch_status' AND (
    (outcome='applied' AND payload->>'status'='submitted')
    OR (outcome='conflict' AND batch.status IN ('submitted','unknown'))
  ) THEN
    result_data := result_data || jsonb_build_object('paymentReference',batch.id);
  END IF;
$reference$||anchor);
END $migration$;
