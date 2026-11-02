-- Local-only manual test; run after applying the draft migration and roll back.
BEGIN;
INSERT INTO auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) VALUES
 ('00000000-0000-4000-8000-000000000001','affiliate-a@example.invalid',now(),now(),'{}'),
 ('00000000-0000-4000-8000-000000000002','affiliate-b@example.invalid',now(),now(),'{}'),
 ('00000000-0000-4000-8000-000000000003','customer@example.invalid',now(),now(),'{}');
INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','QA_A','active'),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','QA_B','active');
INSERT INTO public.affiliate_attributions(user_id,partner_id) VALUES
 ('00000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001');

DO $$ BEGIN
 IF has_table_privilege('anon','public.affiliate_partners','SELECT') OR
    has_table_privilege('authenticated','public.affiliate_partners','INSERT') OR
    has_table_privilege('authenticated','public.affiliate_partners','UPDATE') OR
    has_table_privilege('authenticated','public.affiliate_partners','DELETE') OR
    has_table_privilege('authenticated','public.affiliate_attributions','SELECT') OR
    has_table_privilege('authenticated','public.affiliate_attributions','INSERT') THEN
   RAISE EXCEPTION 'Unexpected browser privilege';
 END IF;
 BEGIN
   UPDATE public.affiliate_attributions SET partner_id='10000000-0000-4000-8000-000000000002';
   RAISE EXCEPTION 'Attribution was mutable';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'Affiliate attribution is immutable' THEN RAISE; END IF;
 END;
 BEGIN
   DELETE FROM public.affiliate_attributions;
   RAISE EXCEPTION 'Attribution was deletable';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'Affiliate attribution is immutable' THEN RAISE; END IF;
 END;
 BEGIN
   INSERT INTO public.affiliate_attributions(user_id,partner_id) VALUES
     ('00000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002');
   RAISE EXCEPTION 'Duplicate attribution accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.affiliate_partners) <> 1 OR
    EXISTS (SELECT 1 FROM public.affiliate_partners WHERE code = 'QA_B') THEN
   RAISE EXCEPTION 'Partner rows not isolated';
 END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.affiliate_partners) THEN RAISE EXCEPTION 'Customer can see partners'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
