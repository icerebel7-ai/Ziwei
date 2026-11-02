-- Existing unkeyed receipts remain unchanged. A key binds one actor's upload
-- attempt to one immutable simulated batch/file fingerprint.
ALTER TABLE public.affiliate_simulation_receipts ADD COLUMN request_id uuid;
CREATE UNIQUE INDEX affiliate_receipts_actor_request ON public.affiliate_simulation_receipts(created_by,request_id) WHERE request_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.affiliate_receipts(p_actor_id uuid,p_action text,p_payload jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 v_admin boolean; v_batch public.affiliate_batches%ROWTYPE; v_receipt public.affiliate_simulation_receipts%ROWTYPE;
 v_id uuid; v_request_id uuid; v_owner boolean; v_mime text; v_hash text; v_size integer; v_items jsonb;
BEGIN
 SELECT p.role='admin' INTO v_admin FROM public.profiles p WHERE p.id=p_actor_id;
 IF v_admin IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action IN ('reserve','list') THEN
  IF jsonb_typeof(p_payload->'batch_id') IS DISTINCT FROM 'string' OR coalesce(p_payload->>'batch_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   RAISE EXCEPTION 'Invalid batch' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_batch FROM public.affiliate_batches WHERE id=(p_payload->>'batch_id')::uuid AND simulation;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.affiliate_partners WHERE id=v_batch.partner_id AND user_id=p_actor_id) INTO v_owner;
  IF p_action='reserve' THEN
   IF NOT v_admin THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
   IF jsonb_typeof(p_payload->'mime') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'sha256') IS DISTINCT FROM 'string'
      OR jsonb_typeof(p_payload->'size') IS DISTINCT FROM 'number' OR coalesce(p_payload->>'size','') !~ '^[0-9]{1,7}$' THEN
    RAISE EXCEPTION 'Invalid file metadata' USING ERRCODE='22023'; END IF;
   v_mime:=p_payload->>'mime'; v_hash:=p_payload->>'sha256'; v_size:=(p_payload->>'size')::integer;
   IF v_mime NOT IN ('application/pdf','image/png','image/jpeg') OR v_hash !~ '^[0-9a-f]{64}$' OR v_size NOT BETWEEN 1 AND 5242880 THEN
    RAISE EXCEPTION 'Invalid file metadata' USING ERRCODE='22023'; END IF;
   -- A missing key is reserved for the existing Edge version. New clients send
   -- a random UUID and reuse it only for the same file and batch.
   IF p_payload ? 'request_id' THEN
    IF jsonb_typeof(p_payload->'request_id') IS DISTINCT FROM 'string' OR coalesce(p_payload->>'request_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
     RAISE EXCEPTION 'Invalid request ID' USING ERRCODE='22023'; END IF;
    v_request_id := (p_payload->>'request_id')::uuid;
   END IF;
   v_id:=gen_random_uuid();
   INSERT INTO public.affiliate_simulation_receipts(id,batch_id,object_key,mime,size_bytes,sha256,created_by,request_id)
    VALUES(v_id,v_batch.id,'simulation/'||v_id::text,v_mime,v_size,v_hash,p_actor_id,v_request_id)
    ON CONFLICT (created_by,request_id) WHERE request_id IS NOT NULL DO NOTHING RETURNING * INTO v_receipt;
   IF NOT FOUND THEN
    -- Separate statement sees the winner after a concurrent insert commits.
    SELECT * INTO v_receipt FROM public.affiliate_simulation_receipts
      WHERE created_by=p_actor_id AND request_id=v_request_id FOR UPDATE;
    IF NOT FOUND OR v_receipt.batch_id<>v_batch.id OR v_receipt.mime<>v_mime OR v_receipt.size_bytes<>v_size OR v_receipt.sha256<>v_hash OR v_receipt.status NOT IN ('pending','ready') THEN
     RAISE EXCEPTION 'Request ID does not match this receipt' USING ERRCODE='22023'; END IF;
   ELSE
    INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,'receipt_reserve',jsonb_build_object('receipt_id',v_receipt.id,'batch_id',v_batch.id));
   END IF;
   RETURN jsonb_build_object('receipt_id',v_receipt.id,'object_key',v_receipt.object_key,'mime',v_mime,'size',v_size,'sha256',v_hash,'status',v_receipt.status);
  END IF;
  IF NOT (v_admin OR v_owner) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'mime',r.mime,'size',r.size_bytes,'sha256',r.sha256,'created_at',r.created_at) ORDER BY r.created_at,r.id),'[]'::jsonb)
   INTO v_items FROM public.affiliate_simulation_receipts r WHERE r.batch_id=v_batch.id AND r.status='ready';
  RETURN jsonb_build_object('receipts',v_items);
 ELSIF p_action IN ('complete','abandon','access') THEN
  IF jsonb_typeof(p_payload->'receipt_id') IS DISTINCT FROM 'string' OR coalesce(p_payload->>'receipt_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   RAISE EXCEPTION 'Invalid receipt' USING ERRCODE='22023'; END IF;
  SELECT r.* INTO v_receipt FROM public.affiliate_simulation_receipts r JOIN public.affiliate_batches b ON b.id=r.batch_id
   WHERE r.id=(p_payload->>'receipt_id')::uuid AND b.simulation FOR UPDATE OF r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  IF p_action IN ('complete','abandon') THEN
   IF NOT v_admin OR v_receipt.created_by<>p_actor_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
   IF p_action='complete' AND v_receipt.status='ready' AND v_receipt.request_id IS NOT NULL THEN
    RETURN jsonb_build_object('receipt_id',v_receipt.id,'status','ready');
   END IF;
   IF v_receipt.status<>'pending' OR (p_action='complete' AND v_receipt.request_id IS NULL AND v_receipt.created_at<now()-interval '1 hour' AND p_payload->'recover_legacy' IS DISTINCT FROM 'true'::jsonb) THEN
    RAISE EXCEPTION 'Invalid receipt state' USING ERRCODE='22023'; END IF;
   UPDATE public.affiliate_simulation_receipts SET status=CASE WHEN p_action='complete' THEN 'ready' ELSE 'abandoned' END,
    completed_at=CASE WHEN p_action='complete' THEN now() ELSE NULL END WHERE id=v_receipt.id;
   INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,'receipt_'||p_action,jsonb_build_object('receipt_id',v_receipt.id,'batch_id',v_receipt.batch_id));
   RETURN jsonb_build_object('receipt_id',v_receipt.id,'status',CASE WHEN p_action='complete' THEN 'ready' ELSE 'abandoned' END);
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.affiliate_batches b JOIN public.affiliate_partners p ON p.id=b.partner_id WHERE b.id=v_receipt.batch_id AND p.user_id=p_actor_id) INTO v_owner;
  IF NOT (v_admin OR v_owner) OR v_receipt.status<>'ready' THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  INSERT INTO public.affiliate_finance_audit(actor_id,action,details) VALUES(p_actor_id,'receipt_access',jsonb_build_object('receipt_id',v_receipt.id,'batch_id',v_receipt.batch_id));
  RETURN jsonb_build_object('receipt_id',v_receipt.id,'object_key',v_receipt.object_key,'mime',v_receipt.mime,'size',v_receipt.size_bytes,'sha256',v_receipt.sha256);
 END IF;
 RAISE EXCEPTION 'Unknown receipt action' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.affiliate_receipts(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.affiliate_receipts(uuid,text,jsonb) TO service_role;
