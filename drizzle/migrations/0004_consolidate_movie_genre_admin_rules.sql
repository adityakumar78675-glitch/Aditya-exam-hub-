DROP POLICY IF EXISTS "Admins manage genres" ON public.movie_genres;
DROP POLICY IF EXISTS "Signed-in users read genres" ON public.movie_genres;
DROP POLICY IF EXISTS "Admins read movie genres" ON public.movie_genres;

CREATE POLICY "Admins read movie genres" ON public.movie_genres FOR SELECT TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert movie genres" ON public.movie_genres FOR INSERT TO authenticated
WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update movie genres" ON public.movie_genres FOR UPDATE TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')))
WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete movie genres" ON public.movie_genres FOR DELETE TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')));