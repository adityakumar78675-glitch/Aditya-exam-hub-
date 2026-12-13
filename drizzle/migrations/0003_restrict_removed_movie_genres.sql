DROP POLICY IF EXISTS "Anyone signed in reads genres" ON public.movie_genres;
CREATE POLICY "Admins read movie genres" ON public.movie_genres FOR SELECT TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin')));