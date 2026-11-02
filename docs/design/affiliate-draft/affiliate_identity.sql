-- Draft foundation only. No application, signup trigger, or attribution-writing
-- RPC is connected in this migration. OAuth/new-user proof is not resolved.
CREATE TABLE public.affiliate_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Za-z0-9_-]{4,64}$'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'suspended', 'terminated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.affiliate_attributions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  partner_id uuid NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_attributions_partner_idx ON public.affiliate_attributions(partner_id);

ALTER TABLE public.affiliate_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_attributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.affiliate_partners, public.affiliate_attributions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.affiliate_partners, public.affiliate_attributions TO service_role;
GRANT SELECT ON public.affiliate_partners TO authenticated;
CREATE POLICY affiliate_partner_read_own ON public.affiliate_partners
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Never expose customer-level attribution rows to partner or browser roles.
-- Administrators must use a future service endpoint that checks profiles.role.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE FUNCTION private.reject_affiliate_attribution_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Affiliate attribution is immutable';
END;
$$;
REVOKE ALL ON FUNCTION private.reject_affiliate_attribution_mutation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER affiliate_attribution_immutable
  BEFORE UPDATE OR DELETE ON public.affiliate_attributions
  FOR EACH ROW EXECUTE FUNCTION private.reject_affiliate_attribution_mutation();
