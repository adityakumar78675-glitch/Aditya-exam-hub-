CREATE TABLE public.ai_presentations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  subject text,
  class_level text,
  language text NOT NULL DEFAULT 'English',
  source_mode text NOT NULL,
  source_name text,
  slides jsonb NOT NULL DEFAULT '[]'::jsonb,
  slide_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready')),
  generation_status text NOT NULL DEFAULT 'completed' CHECK (generation_status IN ('generating', 'completed', 'failed')),
  pptx_path text,
  download_count integer NOT NULL DEFAULT 0,
  downloaded_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_presentations TO authenticated;
GRANT ALL ON public.ai_presentations TO service_role;
ALTER TABLE public.ai_presentations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read own AI presentations" ON public.ai_presentations FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins create own AI presentations" ON public.ai_presentations FOR INSERT TO authenticated
WITH CHECK (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update own AI presentations" ON public.ai_presentations FOR UPDATE TO authenticated
USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')))
WITH CHECK (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete own AI presentations" ON public.ai_presentations FOR DELETE TO authenticated
USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));

CREATE TRIGGER ai_presentations_set_updated_at BEFORE UPDATE ON public.ai_presentations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX ai_presentations_user_updated_idx ON public.ai_presentations (user_id, updated_at DESC);

CREATE POLICY "Admins upload own AI presentations" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'ai-presentations' AND owner_id = (select auth.uid())::text AND (select public.has_role((select auth.uid()), 'admin')) AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Admins read own AI presentations files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'ai-presentations' AND owner_id = (select auth.uid())::text AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update own AI presentations files" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'ai-presentations' AND owner_id = (select auth.uid())::text AND (select public.has_role((select auth.uid()), 'admin')))
WITH CHECK (bucket_id = 'ai-presentations' AND owner_id = (select auth.uid())::text AND (select public.has_role((select auth.uid()), 'admin')) AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Admins delete own AI presentations files" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'ai-presentations' AND owner_id = (select auth.uid())::text AND (select public.has_role((select auth.uid()), 'admin')));