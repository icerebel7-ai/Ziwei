BEGIN;
-- Authorize through the same pilot and membership checks as the dashboard.
-- Scope is derived from the authenticated actor, never the request payload.
CREATE FUNCTION public.affiliate_statement(p_actor_id uuid,p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' SET timezone='UTC' AS $$
DECLARE
  audit boolean := p_action='audit_statement';
  partner uuid;
  report jsonb;
BEGIN
  IF audit THEN
    PERFORM public.affiliate_finance(p_actor_id,'admin_overview','{}');
  ELSIF p_action='partner_statement' THEN
    partner := (public.affiliate_finance(p_actor_id,'partner_overview','{}')#>>'{membership,id}')::uuid;
    IF partner IS NULL THEN RAISE insufficient_privilege; END IF;
  ELSE
    RAISE insufficient_privilege;
  END IF;

  WITH entries AS (
    SELECT l.*,c.paid_at,c.rule_snapshot
    FROM public.affiliate_ledger l JOIN public.affiliate_commissions c ON c.id=l.commission_id
    WHERE (audit OR l.partner_id=partner) AND c.simulation AND c.environment='test_mode'
  ), batches AS (
    SELECT * FROM public.affiliate_batches WHERE (audit OR partner_id=partner) AND simulation
  ), totals AS (
    SELECT currency,sum(delta) AS ledger,sum(paid) AS paid FROM (
      SELECT currency,delta_minor AS delta,0 AS paid FROM entries
      UNION ALL
      SELECT currency,0,amount_minor FROM batches WHERE status='paid_simulated'
    ) amounts GROUP BY currency
  )
  SELECT jsonb_build_object('timezone','UTC','simulation',true,'as_of',statement_timestamp(),
    'balances',coalesce((SELECT jsonb_agg(jsonb_build_object('currency',currency,
      'ledger_minor',ledger::text,'paid_minor',paid::text,'closing_minor',(ledger-paid)::text)
      ORDER BY currency) FROM totals),'[]'),
    'entries',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'kind',kind,'currency',currency,'delta_minor',delta_minor::text,'posted_at',created_at,
      'paid_at',paid_at,'available_at',available_at,'mode',rule_snapshot->'mode',
      'window_hours',rule_snapshot->'window_hours','rate_bps',rule_snapshot->'rate_bps')
      || CASE WHEN audit THEN jsonb_build_object('ledger_id',id,'partner_id',partner_id,
        'commission_id',commission_id,'batch_id',batch_id,'rule_id',rule_snapshot->'rule_id',
        'source_key',source_key) ELSE '{}' END
      ORDER BY created_at,id) FROM entries),'[]'),
    'batches',coalesce((SELECT jsonb_agg(jsonb_build_object('created_at',created_at,
      'currency',currency,'amount_minor',amount_minor::text,'status',status)
      || CASE WHEN audit THEN jsonb_build_object('id',b.id,'partner_id',b.partner_id,
        'created_by',b.created_by,'policy_id',b.policy_id,'receipt_reference',b.receipt_reference,
        'ledger_ids',(SELECT jsonb_agg(i.ledger_id ORDER BY i.ledger_id)
          FROM public.affiliate_batch_items i WHERE i.batch_id=b.id),
        'receipts',(SELECT jsonb_agg(jsonb_build_object('id',r.id,'sha256',r.sha256,
          'created_by',r.created_by,'completed_at',r.completed_at) ORDER BY r.id)
          FROM public.affiliate_simulation_receipts r WHERE r.batch_id=b.id AND r.status='ready'),
        'reconciliation',(SELECT to_jsonb(r) FROM private.affiliate_reconciliations r WHERE r.batch_id=b.id))
        || coalesce((SELECT jsonb_build_object(
          'account_version',s.review->'account_version','cutoff_at',s.cutoff_at,
          'review_digest',s.review_digest,'approved_by',s.approved_by,'approved_at',s.approved_at,
          'returned_by',s.returned_by,'return_reason',s.return_reason)
          FROM private.affiliate_batch_basis s WHERE s.batch_id=b.id),'{}')
        || coalesce((SELECT to_jsonb(pc) FROM private.affiliate_payout_checks pc WHERE pc.batch_id=b.id),'{}')
        ELSE '{}' END
      ORDER BY created_at,id) FROM batches b),'[]')
  ) INTO report;
  IF audit THEN
    report := report || jsonb_build_object(
      'policies',coalesce((SELECT jsonb_agg(p ORDER BY effective_at,id) FROM private.affiliate_policies p),'[]'),
      'history',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id::text,
        'actor_id',a.actor_id,'action',a.action,'created_at',a.created_at,
        'details',(SELECT coalesce(jsonb_object_agg(key,value),'{}') FROM jsonb_each(a.details)
          WHERE key IN ('batch_id','status','lookup','reason','event_id','commission_id',
            'resolution','decision','payment_id','return_reason','id','policy_id')))
        ORDER BY a.id) FROM public.affiliate_finance_audit a),'[]'));
  END IF;
  RETURN report;
END $$;
REVOKE ALL ON FUNCTION public.affiliate_statement FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_statement TO service_role;
COMMIT;
