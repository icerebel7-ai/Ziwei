BEGIN;
-- Both callers resolve their own policy and ledger under their existing locks.
CREATE FUNCTION private.check_affiliate_batch(policy private.affiliate_policies, amount bigint,
  submitting boolean, at_time timestamptz, previous_paid timestamptz)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF policy.id IS NULL THEN RETURN; END IF;
  IF submitting THEN
    IF NOT policy.payout_enabled THEN RAISE EXCEPTION 'Simulated submission disabled'; END IF;
    IF amount NOT BETWEEN policy.minimum_minor AND policy.limit_minor THEN
      RAISE EXCEPTION 'Batch outside approved bounds';
    END IF;
  ELSE
    IF amount<policy.minimum_minor THEN RAISE EXCEPTION 'No eligible amount or below threshold'; END IF;
    IF amount>policy.limit_minor THEN RAISE EXCEPTION 'Batch limit exceeded'; END IF;
    IF previous_paid+make_interval(hours=>24*policy.cycle_days)>at_time THEN
      RAISE EXCEPTION 'Settlement cycle still open';
    END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION private.check_affiliate_batch FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.check_affiliate_batch TO service_role;

DO $migration$
DECLARE
  def text:=pg_get_functiondef('public.affiliate_rehearsal_command(uuid,text,uuid,jsonb)'::regprocedure);
  draft text:='run.batch_minor := run.commission_minor-run.reversal_minor-run.offset_minor;';
  send text:='run.attempt_id := gen_random_uuid();';
BEGIN
  IF strpos(def,draft)=0 OR strpos(def,send)=0 THEN RAISE EXCEPTION 'Unexpected rehearsal'; END IF;
  -- Use current settlement rules. Measure cycle spacing on the synthetic timeline.
  def:=replace(def,draft,draft||$s$
      PERFORM private.check_affiliate_batch(private.current_affiliate_policy(NULL,now()),
        run.batch_minor,false,coalesce(run.mature_at,now()),
        (SELECT max(coalesce(r.mature_at,r.created_at)) FROM private.affiliate_rehearsal_runs r
         WHERE r.workspace_id=scope AND r.partner_id=run.partner_id AND r.status='paid'));$s$);
  def:=replace(def,send,$s$
      PERFORM private.check_affiliate_batch(private.current_affiliate_policy(NULL,clock_timestamp()),
        run.batch_minor,true,NULL,NULL);
      $s$||send);
  EXECUTE def;
END $migration$;
COMMIT;
