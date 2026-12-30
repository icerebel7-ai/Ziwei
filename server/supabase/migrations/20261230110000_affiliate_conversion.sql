BEGIN;
-- Expiring candidate tokens must never erase accepted clicks. Backfill only
-- surviving evidence, without copying tokens or inventing browser identities.
CREATE TABLE private.affiliate_clicks (
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id),
  clicked_at timestamptz NOT NULL DEFAULT now(),
  visitor_hash bytea
);
CREATE INDEX affiliate_clicks_partner_idx ON private.affiliate_clicks(partner_id);
ALTER TABLE private.affiliate_clicks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.affiliate_clicks FROM PUBLIC,anon,authenticated;
GRANT SELECT ON private.affiliate_clicks TO service_role;
GRANT SELECT (total,remaining_net) ON private.order_losses TO service_role;

INSERT INTO private.affiliate_clicks(partner_id,clicked_at)
SELECT partner_id,created_at FROM private.affiliate_candidates;

DO $migration$
DECLARE
  body text := pg_get_functiondef('private.affiliate_identity_core(uuid,text,jsonb)'::regprocedure);
  anchor text := 'RETURNING token,expires_at INTO v_token,v_expires;';
BEGIN
  IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing candidate insert'; END IF;
  EXECUTE replace(body,anchor,anchor || $sql$
    INSERT INTO private.affiliate_clicks(partner_id,visitor_hash)
    VALUES(v_partner.id,
      CASE WHEN p_payload->>'visitor_id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        THEN sha256(uuid_send((p_payload->>'visitor_id')::uuid)) END);$sql$);

  body := pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure);
  anchor := 'private.affiliate_finance_before_pilot(p_actor_id,p_action,p_payload) ||';
  IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing overview gateway'; END IF;
  EXECUTE replace(body,anchor,anchor || $sql$
    CASE WHEN p_action IN ('admin_overview','partner_overview') THEN (
      WITH scope AS (
        SELECT id FROM public.affiliate_partners
        WHERE (p_action='admin_overview' OR user_id=p_actor_id)
          AND (NOT private.affiliate_pilot_restricted() OR private.affiliate_pilot_partner(id))
      ), verified AS (
        SELECT c.currency,p.user_id,c.commission_minor-c.reversed_minor AS commission,
          CASE WHEN c.refunded_gross_minor=0 THEN c.net_minor ELSE (
            SELECT min(l.remaining_net) FROM private.order_losses l
            WHERE l.payment_id=c.payment_id AND l.total=c.refunded_gross_minor
          ) END AS net
        FROM public.affiliate_commissions c JOIN public.payment_logs p ON p.id=c.payment_id
        WHERE c.partner_id IN (SELECT id FROM scope) AND c.environment='test_mode'
          AND c.state='verified' AND c.refunded_gross_minor<c.gross_minor
      )
      SELECT jsonb_build_object(
        'conversions',coalesce((
          SELECT jsonb_agg(t ORDER BY t.currency) FROM (
            SELECT currency,count(DISTINCT user_id) AS buyers,count(*) AS orders,
              CASE WHEN count(net)=count(*) THEN sum(net) END AS net_minor,
              sum(commission) AS commission_minor
            FROM verified GROUP BY currency
          ) t
        ),'[]'::jsonb),
        'traffic',(SELECT jsonb_build_object(
          'clicks',count(*),'visitors',count(DISTINCT visitor_hash),
          'registrations',(SELECT count(DISTINCT user_id) FROM public.affiliate_attributions WHERE partner_id IN (SELECT id FROM scope))
        ) FROM private.affiliate_clicks WHERE partner_id IN (SELECT id FROM scope))
      )
    ) ELSE '{}'::jsonb END ||
  $sql$);
END
$migration$;
COMMIT;
