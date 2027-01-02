BEGIN;
-- Snapshot the scope of existing and newly provisioned identities. Lifting the
-- global restriction must never promote a rehearsal account automatically.
ALTER TABLE public.affiliate_partners ADD COLUMN simulation_only boolean NOT NULL
  DEFAULT private.affiliate_pilot_restricted();

-- A pilot may have been lifted before migration. Disabled members also retain
-- their rehearsal history.
UPDATE public.affiliate_partners p SET simulation_only=true
WHERE NOT p.simulation_only AND EXISTS (
  SELECT 1 FROM private.affiliate_pilot_members m WHERE m.user_id=p.user_id
);

CREATE FUNCTION private.affiliate_can_share(p public.affiliate_partners)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT p.status='active' AND NOT p.simulation_only AND NOT private.affiliate_pilot_restricted()
$$;
REVOKE ALL ON FUNCTION private.affiliate_can_share(public.affiliate_partners) FROM PUBLIC,anon,authenticated;

-- Preserve the public rate limiter, command receipts and original intent deadlines.
DO $migration$
DECLARE body text; anchor text; replacement text;
BEGIN
  body:=pg_get_functiondef('private.affiliate_identity_core(uuid,text,jsonb)'::regprocedure);
  FOR anchor,replacement IN VALUES
    ('WHERE code=v_code AND status=''active''','WHERE code=v_code AND private.affiliate_can_share(affiliate_partners)'),
    ('AND p.status=''active''','AND private.affiliate_can_share(p)'),
    ('ELSE to_jsonb(v_partner) END','ELSE to_jsonb(v_partner)||jsonb_build_object(''can_share'',private.affiliate_can_share(v_partner)) END'),
    ('jsonb_build_object(''email'',pr.email)','jsonb_build_object(''email'',pr.email,''can_share'',private.affiliate_can_share(p))')
  LOOP
    IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing partner access anchor %',anchor; END IF;
    body:=replace(body,anchor,replacement);
  END LOOP;
  EXECUTE body;

  body:=pg_get_functiondef('private.consume_affiliate_intent(uuid,text)'::regprocedure);
  anchor:='v_partner.status <> ''active''';
  IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing partner binding guard'; END IF;
  EXECUTE replace(body,anchor,'NOT private.affiliate_can_share(v_partner)');
END $migration$;
COMMIT;
