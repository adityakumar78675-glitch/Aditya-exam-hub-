DROP POLICY IF EXISTS "View movie posters" ON storage.objects;
CREATE POLICY "View movie posters" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'movie-posters' AND (owner_id = (select auth.uid())::text OR (select public.has_role((select auth.uid()), 'admin'))));

DROP POLICY IF EXISTS "Stream published movie videos" ON storage.objects;
CREATE POLICY "Stream published movie videos" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'movie-videos' AND (owner_id = (select auth.uid())::text OR (select public.has_role((select auth.uid()), 'admin'))));

DROP POLICY IF EXISTS "note covers readable by authenticated" ON storage.objects;
CREATE POLICY "note covers readable by authenticated" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'note-covers'
  AND (
    owner_id = (select auth.uid())::text
    OR (select public.has_role((select auth.uid()), 'admin'))
    OR (
      NOT (select public.is_blocked((select auth.uid())))
      AND EXISTS (
        SELECT 1 FROM public.extra_notes n
        WHERE n.batch_id::text = (storage.foldername(storage.objects.name))[1]
          AND (
            EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id = (select auth.uid()) AND e.batch_id = n.batch_id)
            OR EXISTS (SELECT 1 FROM public.batches b WHERE b.id = n.batch_id AND COALESCE(b.discount_price, b.price, 0) = 0)
          )
      )
    )
  )
);