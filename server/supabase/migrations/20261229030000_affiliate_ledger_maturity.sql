-- Keep original ledger timestamps, including pre-migration refunds. Check the
-- current order maturity too, so pilot clock advancement works for both signs.
DO $$
DECLARE
  definition text := pg_get_functiondef('private.affiliate_finance_before_pilot(uuid,text,jsonb)'::regprocedure);
BEGIN
  definition := replace(definition, 'l.available_at<=now() AND (lc.state',
                                    'l.available_at<=now() AND lc.mature_at<=now() AND (lc.state');
  definition := replace(definition, 'l.available_at<=now() AND (ac.state',
                                    'l.available_at<=now() AND ac.mature_at<=now() AND (ac.state');
  -- Fail closed if an earlier migration changed summary, sum or reservation.
  IF array_length(string_to_array(definition,'l.available_at<=now() AND lc.mature_at<=now()'),1) <> 2
     OR array_length(string_to_array(definition,'l.available_at<=now() AND ac.mature_at<=now()'),1) <> 3 THEN
    RAISE EXCEPTION 'Unexpected affiliate finance maturity predicates';
  END IF;
  EXECUTE definition;
END $$;
