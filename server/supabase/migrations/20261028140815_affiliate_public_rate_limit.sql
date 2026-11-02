-- Anonymous entry points are bounded in the database as well as at the HTTP boundary.
-- The Edge Function supplies only a SHA-256 request key, never a raw client IP.
CREATE TABLE private.affiliate_public_rate_limits (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0)
);
ALTER TABLE private.affiliate_public_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_public_rate_limits FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX affiliate_public_rate_limits_window_idx ON private.affiliate_public_rate_limits(window_started_at);
CREATE INDEX affiliate_candidates_expiry_idx ON private.affiliate_candidates(expires_at);
CREATE INDEX affiliate_signup_intents_unconsumed_expiry_idx ON private.affiliate_signup_intents(expires_at) WHERE consumed_by IS NULL;

-- Keep the privileged implementation private. Only this guarded gateway remains exposed.
ALTER FUNCTION public.affiliate_identity(uuid,text,jsonb) SET SCHEMA private;
ALTER FUNCTION private.affiliate_identity(uuid,text,jsonb) RENAME TO affiliate_identity_core;
REVOKE ALL ON FUNCTION private.affiliate_identity_core(uuid,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.affiliate_identity(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_now timestamptz:=clock_timestamp();
  v_count integer;
  -- Fixed fallback for SQL/integration callers without a client address.
  v_key text:=coalesce(p_payload->>'_request_key','2f183a4e64493af3f377f245e1c939bb22cb68b7a51aafdf5299f75f93272ba1');
BEGIN
  IF p_action IN ('validate_candidate','prepare_signup') THEN
    IF v_key !~ '^[0-9a-f]{64}$' THEN
      RAISE invalid_parameter_value USING MESSAGE='Invalid anonymous request key';
    END IF;
    INSERT INTO private.affiliate_public_rate_limits(key_hash,window_started_at,request_count)
    VALUES(v_key,v_now,1)
    ON CONFLICT(key_hash) DO UPDATE SET
      window_started_at=CASE WHEN affiliate_public_rate_limits.window_started_at<=v_now-interval '10 minutes'
        THEN v_now ELSE affiliate_public_rate_limits.window_started_at END,
      request_count=CASE WHEN affiliate_public_rate_limits.window_started_at<=v_now-interval '10 minutes'
        THEN 1 ELSE affiliate_public_rate_limits.request_count+1 END
    RETURNING request_count INTO v_count;
    IF v_count>120 THEN
      RAISE EXCEPTION USING ERRCODE='53000',MESSAGE='Too many anonymous affiliate requests';
    END IF;

    -- Bounded, non-blocking cleanup. Consumed intents are retained as evidence;
    -- customer attribution and financial records are never touched here.
    DELETE FROM private.affiliate_candidates WHERE token IN (
      SELECT token FROM private.affiliate_candidates WHERE expires_at<=v_now
      ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
    );
    DELETE FROM private.affiliate_signup_intents WHERE token IN (
      SELECT token FROM private.affiliate_signup_intents WHERE consumed_by IS NULL AND expires_at<=v_now
      ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
    );
    DELETE FROM private.affiliate_public_rate_limits WHERE key_hash IN (
      SELECT key_hash FROM private.affiliate_public_rate_limits WHERE window_started_at<v_now-interval '24 hours'
      ORDER BY window_started_at LIMIT 100 FOR UPDATE SKIP LOCKED
    );
  END IF;
  RETURN private.affiliate_identity_core(p_actor_id,p_action,p_payload-'_request_key');
END;
$$;
REVOKE ALL ON FUNCTION public.affiliate_identity(uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_identity(uuid,text,jsonb) TO service_role;
