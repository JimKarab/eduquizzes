CREATE TABLE public.admin_login_aliases (
 username text PRIMARY KEY CHECK (username = lower(trim(username))),
 user_id uuid NOT NULL UNIQUE,
 email text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_login_aliases TO service_role;
ALTER TABLE public.admin_login_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators read teacher accounts" ON public.teachers FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Administrators read classes" ON public.classes FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Administrators update classes" ON public.classes FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Administrators count class memberships" ON public.class_students FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));