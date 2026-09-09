-- Anonymous readers must not evaluate the authenticated-only admin helper.
ALTER POLICY "Admins can manage articles" ON public.articles
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));
