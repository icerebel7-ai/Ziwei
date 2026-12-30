-- Read sharing rights in the same statement as the ledger. Never expose a
-- promotion code on a suspended or rehearsal statement.
DO $migration$
DECLARE
  body text := pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure);
  anchor text := $sql$WHEN p_action='partner_overview' THEN jsonb_build_object('current_policy',$sql$;
BEGIN
  IF strpos(body,anchor)=0 THEN RAISE EXCEPTION 'Missing partner overview anchor'; END IF;
  EXECUTE replace(body,anchor,$sql$WHEN p_action='partner_overview' THEN jsonb_build_object(
    'membership',(SELECT jsonb_build_object(
      'id',ap.id,'status',ap.status,'can_share',private.affiliate_can_share(ap),
      'code',CASE WHEN private.affiliate_can_share(ap) THEN ap.code END)
      FROM public.affiliate_partners ap WHERE ap.user_id=p_actor_id),
    'current_policy',$sql$);
END
$migration$;
