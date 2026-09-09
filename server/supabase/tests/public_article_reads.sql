BEGIN;
INSERT INTO public.articles (category, slug, title_zh, title_en, is_published)
VALUES ('basics', '__seo_rls_published__', 'SEO test', 'SEO test', true),
       ('basics', '__seo_rls_draft__', 'SEO test', 'SEO test', false);
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.articles WHERE slug = '__seo_rls_published__') <> 1 THEN
    RAISE EXCEPTION 'Anonymous readers cannot read published articles';
  END IF;
  IF EXISTS (SELECT 1 FROM public.articles WHERE slug = '__seo_rls_draft__') THEN
    RAISE EXCEPTION 'Anonymous readers can read drafts';
  END IF;
  UPDATE public.articles SET title_en = 'modified' WHERE slug = '__seo_rls_published__';
  IF FOUND THEN RAISE EXCEPTION 'Anonymous readers can update articles'; END IF;
  DELETE FROM public.articles WHERE slug = '__seo_rls_published__';
  IF FOUND THEN RAISE EXCEPTION 'Anonymous readers can delete articles'; END IF;
  BEGIN
    INSERT INTO public.articles (category, slug, title_zh, title_en)
    VALUES ('basics', '__seo_rls_insert__', 'SEO test', 'SEO test');
    RAISE EXCEPTION 'Anonymous readers can insert articles';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.articles WHERE slug = '__seo_rls_draft__') THEN
    RAISE EXCEPTION 'Non-admin can read drafts';
  END IF;
  UPDATE public.articles SET title_en = 'modified' WHERE slug = '__seo_rls_published__';
  IF FOUND THEN RAISE EXCEPTION 'Non-admin can update articles'; END IF;
END $$;
RESET ROLE;
SELECT 'Public article RLS checks passed; fixtures rolled back' AS result;
ROLLBACK;
