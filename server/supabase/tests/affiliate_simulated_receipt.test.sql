BEGIN;
DO $$
DECLARE
  v_actor uuid:=gen_random_uuid();
  v_target uuid:=gen_random_uuid();
  v_request uuid:=gen_random_uuid();
  v_result jsonb;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data)
    VALUES(v_actor,v_actor||'@example.invalid','{}');
  UPDATE public.profiles SET role='admin' WHERE id=v_actor;
  BEGIN
    v_result:=public.affiliate_reserve_simulated_receipt(v_actor,v_request,v_target,100);
    IF v_result->'dispatch' IS DISTINCT FROM 'true'::jsonb THEN
      RAISE EXCEPTION 'Reservation did not grant dispatch';
    END IF;
    RAISE EXCEPTION 'Forced rollback' USING ERRCODE='P0200';
  EXCEPTION WHEN SQLSTATE 'P0200' THEN
    NULL;
  END;
  IF EXISTS (SELECT 1 FROM private.affiliate_command_executions WHERE actor_id=v_actor) THEN
    RAISE EXCEPTION 'Rolled-back reservation persisted';
  END IF;
  v_result:=public.affiliate_reserve_simulated_receipt(v_actor,v_request,v_target,100);
  IF v_result->'dispatch' IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Rolled-back reservation prevented a new claim';
  END IF;
  v_result:=public.affiliate_reserve_simulated_receipt(v_actor,v_request,v_target,100);
  IF v_result ? 'dispatch' OR v_result->>'category' IS DISTINCT FROM 'unknown'
    OR v_result->'data'->>'reservedMinor' IS DISTINCT FROM '100' THEN
    RAISE EXCEPTION 'Replay lost the pending reservation or granted dispatch twice';
  END IF;
  IF has_function_privilege('anon','public.affiliate_reserve_simulated_receipt(uuid,uuid,uuid,integer)','EXECUTE')
    OR has_function_privilege('authenticated','public.affiliate_reserve_simulated_receipt(uuid,uuid,uuid,integer)','EXECUTE') THEN
    RAISE EXCEPTION 'Browser can invoke the simulated adapter RPC';
  END IF;
END $$;
ROLLBACK;
