ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'admin';
CREATE OR REPLACE FUNCTION public.set_initial_role(_role public.app_role, _full_name text DEFAULT NULL::text)
RETURNS public.app_role LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $function$
DECLARE
 v_uid UUID := auth.uid();
 v_email TEXT := NULLIF(lower(COALESCE(auth.jwt() ->> 'email', '')), '');
 v_name TEXT := NULLIF(trim(COALESCE(_full_name, '')), '');
 v_existing public.app_role;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 IF _role NOT IN ('teacher', 'student') THEN RAISE EXCEPTION 'Ο ρόλος διαχειριστή δεν είναι διαθέσιμος μέσω εγγραφής.'; END IF;
 SELECT role INTO v_existing FROM public.user_roles WHERE user_id = v_uid;
 IF v_existing IS NULL THEN
  INSERT INTO public.user_roles (user_id, role, full_name) VALUES (v_uid, _role, v_name) ON CONFLICT (user_id) DO NOTHING;
  SELECT role INTO v_existing FROM public.user_roles WHERE user_id = v_uid;
 ELSIF v_name IS NOT NULL THEN
  UPDATE public.user_roles SET full_name = v_name WHERE user_id = v_uid AND (full_name IS NULL OR full_name = '');
 END IF;
 IF v_existing = 'teacher' THEN
  INSERT INTO public.teachers (user_id, full_name, email) VALUES (v_uid, v_name, v_email)
  ON CONFLICT (user_id) DO UPDATE SET full_name = COALESCE(NULLIF(public.teachers.full_name, ''), EXCLUDED.full_name), email = COALESCE(NULLIF(public.teachers.email, ''), EXCLUDED.email), updated_at = now();
 ELSIF v_existing = 'student' THEN
  INSERT INTO public.students (user_id, full_name, email) VALUES (v_uid, v_name, v_email)
  ON CONFLICT (user_id) DO UPDATE SET full_name = COALESCE(NULLIF(public.students.full_name, ''), EXCLUDED.full_name), email = COALESCE(NULLIF(public.students.email, ''), EXCLUDED.email), updated_at = now();
 END IF;
 RETURN v_existing;
END;
$function$;