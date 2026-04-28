DROP POLICY "accidents_insert_auth" ON public.accidents;
CREATE POLICY "accidents_insert_own_dataset" ON public.accidents FOR INSERT TO authenticated
  WITH CHECK (
    dataset_id IS NULL
    OR EXISTS (SELECT 1 FROM public.datasets d WHERE d.id = dataset_id AND (d.user_id = auth.uid() OR d.user_id IS NULL))
  );

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;