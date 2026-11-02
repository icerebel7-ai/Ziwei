-- Read-only reports are reachable only through the authenticated Edge dispatcher.
CREATE FUNCTION public.affiliate_reports(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_admin boolean; v_search text; v_pattern text; v_items jsonb; v_complete boolean;
 v_batch public.affiliate_batches%ROWTYPE; v_batch_id uuid;
BEGIN
 SELECT p.role='admin' INTO v_admin FROM public.profiles p WHERE p.id=p_actor_id;
 IF v_admin IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='admin_users' THEN
  IF NOT v_admin THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_payload->'search') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Search text required' USING ERRCODE='22023'; END IF;
  v_search:=trim(p_payload->>'search');
  IF length(v_search) NOT BETWEEN 3 AND 100 THEN RAISE EXCEPTION 'Search length must be 3 to 100 characters' USING ERRCODE='22023'; END IF;
  v_pattern:='%'||replace(replace(replace(v_search,chr(92),chr(92)||chr(92)),'%',chr(92)||'%'),'_',chr(92)||'_')||'%';
  RETURN jsonb_build_object('users',coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY lower(coalesce(u.email,'')),u.id)
   FROM (SELECT p.id,p.email,p.full_name FROM public.profiles p
    WHERE p.email ILIKE v_pattern ESCAPE chr(92) OR p.full_name ILIKE v_pattern ESCAPE chr(92) OR p.id::text ILIKE v_pattern ESCAPE chr(92)
    ORDER BY lower(coalesce(p.email,'')),p.id LIMIT 20) u),'[]'::jsonb));
 ELSIF p_action='batch_detail' THEN
  IF jsonb_typeof(p_payload->'batch_id') IS DISTINCT FROM 'string' OR coalesce(p_payload->>'batch_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   RAISE EXCEPTION 'A valid batch ID is required' USING ERRCODE='22023';
  END IF;
  v_batch_id:=(p_payload->>'batch_id')::uuid;
  SELECT b.* INTO v_batch FROM public.affiliate_batches b WHERE b.id=v_batch_id
   AND (v_admin OR EXISTS(SELECT 1 FROM public.affiliate_partners p WHERE p.id=b.partner_id AND p.user_id=p_actor_id));
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  -- batch_items are the historical composition. ledger.batch_id is a mutable
  -- reservation and is deliberately never used to recover an old statement.
  WITH recorded AS (
   SELECT bi.ledger_id,l.commission_id,c.payment_id,l.delta_minor,l.kind,l.currency,c.rule_snapshot,l.created_at,
    coalesce(l.id IS NOT NULL AND c.id IS NOT NULL
     AND l.partner_id=v_batch.partner_id AND c.partner_id=v_batch.partner_id
     AND l.currency=v_batch.currency AND c.currency=v_batch.currency
     AND c.simulation=v_batch.simulation AND (NOT v_batch.simulation OR c.environment='test_mode'),false) AS matches_batch
   FROM public.affiliate_batch_items bi
   LEFT JOIN public.affiliate_ledger l ON l.id=bi.ledger_id
   LEFT JOIN public.affiliate_commissions c ON c.id=l.commission_id
   WHERE bi.batch_id=v_batch.id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('ledger_id',r.ledger_id,'commission_id',r.commission_id,'payment_id',r.payment_id,
    'delta_minor',r.delta_minor::text,'kind',r.kind,'currency',r.currency,'rule_snapshot',r.rule_snapshot)
    ORDER BY r.created_at,r.ledger_id) FILTER(WHERE r.matches_batch),'[]'::jsonb),
   count(*)>0 AND count(*) FILTER(WHERE r.matches_batch)=count(*) AND
    coalesce(sum(r.delta_minor) FILTER(WHERE r.matches_batch)=v_batch.amount_minor::numeric,false)
   INTO v_items,v_complete FROM recorded r;
  RETURN jsonb_build_object('batch',jsonb_build_object('id',v_batch.id,'partner_id',v_batch.partner_id,'currency',v_batch.currency,
    'amount_minor',v_batch.amount_minor::text,'status',v_batch.status,'simulation',v_batch.simulation,
    'receipt_reference',v_batch.receipt_reference,'created_at',v_batch.created_at),
    'items',v_items,'composition_complete',v_complete);
 END IF;
 RAISE EXCEPTION 'Unknown report action' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.affiliate_reports(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_reports(uuid,text,jsonb) TO service_role;
