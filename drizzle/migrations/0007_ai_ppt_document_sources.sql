ALTER TABLE public.ai_presentations ADD COLUMN IF NOT EXISTS source_path text;
ALTER TABLE public.ai_presentations ADD COLUMN IF NOT EXISTS source_data jsonb;

CREATE POLICY "Admins upload own AI PPT sources" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'ai-ppt-sources' AND owner_id = ((SELECT auth.uid()))::text AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) AND (storage.foldername(name))[1] = ((SELECT auth.uid()))::text);
CREATE POLICY "Admins read own AI PPT sources" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'ai-ppt-sources' AND owner_id = ((SELECT auth.uid()))::text AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins delete own AI PPT sources" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'ai-ppt-sources' AND owner_id = ((SELECT auth.uid()))::text AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Authenticated read communities" ON public.communities;
CREATE POLICY "Read active communities or admin" ON public.communities FOR SELECT TO authenticated
USING (is_active = true OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));