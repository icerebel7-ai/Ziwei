-- Use the installed 40% seed for signed purchases when no reviewed policy or
-- negotiated legacy rule applies. Leave existing snapshots and pilot fixtures intact.
DO $migration$
DECLARE
 def text:=pg_get_functiondef('public.capture_affiliate_commission(uuid)'::regprocedure);
 anchor text:='END IF; first_paid:=NOT EXISTS';
BEGIN
 IF strpos(def,anchor)=0 THEN RAISE EXCEPTION 'Missing commission fallback'; END IF;
 EXECUTE replace(def,anchor,$patch$
  IF p.affiliate_fact_required AND r.partner_id IS NULL AND r.created_by IS NULL
     AND r.mode='first_only' AND r.first_bps=4000 AND r.repeat_bps=4000 THEN
    r.mode:='registration';
    policy.id:=r.id;
    policy.effective_at:=r.effective_at;
    policy.window_hours:=720;
    policy.freeze_hours:=720;
  END IF;
  END IF; first_paid:=NOT EXISTS$patch$);
END $migration$;

-- Keep the existing actor and pilot checks. Expose only aggregate counts.
DO $migration$
DECLARE
 def text:=pg_get_functiondef('public.affiliate_finance(uuid,text,jsonb)'::regprocedure);
 anchor text:='WHERE ap.user_id=p_actor_id AND v.id IS NOT NULL))';
BEGIN
 IF strpos(def,anchor)=0 THEN RAISE EXCEPTION 'Missing partner policy'; END IF;
 def:=replace(def,'''current_policy'',(','''current_policy'',coalesce((');
 EXECUTE replace(def,anchor,$patch$
   WHERE ap.user_id=p_actor_id AND v.id IS NOT NULL),(
    SELECT jsonb_build_object('rate_bps',r.first_bps,'window_hours',720,'freeze_hours',720)
    FROM public.affiliate_partners ap CROSS JOIN LATERAL (
      SELECT * FROM public.affiliate_rules WHERE (partner_id=ap.id OR partner_id IS NULL)
      AND effective_at<=now() ORDER BY (partner_id IS NOT NULL) DESC,effective_at DESC,id DESC LIMIT 1
    ) r WHERE ap.user_id=p_actor_id AND r.partner_id IS NULL AND r.created_by IS NULL
      AND r.mode='first_only' AND r.first_bps=4000 AND r.repeat_bps=4000)),
   'registration_count',(SELECT count(*) FROM public.affiliate_attributions a
     JOIN public.affiliate_partners ap ON ap.id=a.partner_id WHERE ap.user_id=p_actor_id),
   'verified_buyers',(SELECT count(DISTINCT p.user_id) FROM public.affiliate_commissions c
     JOIN public.affiliate_partners ap ON ap.id=c.partner_id
     JOIN public.payment_logs p ON p.id=c.payment_id
     WHERE ap.user_id=p_actor_id AND c.environment='test_mode' AND c.state='verified'
       AND c.refunded_gross_minor<c.gross_minor))
 $patch$);
END $migration$;
