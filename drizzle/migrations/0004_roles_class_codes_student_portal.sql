-- 1. User roles enum and table
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.app_role AS ENUM ('teacher', 'student');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, anon;

DROP POLICY IF EXISTS "Users can read own role" ON public.user_roles;
CREATE POLICY "Users can read own role"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Safe RPC to set initial role (only if user has no role yet)
CREATE OR REPLACE FUNCTION public.set_initial_role(_role public.app_role, _full_name TEXT DEFAULT NULL)
RETURNS public.app_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.app_role;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role INTO v_existing FROM public.user_roles WHERE user_id = v_uid;
  IF v_existing IS NOT NULL THEN
    IF _full_name IS NOT NULL AND trim(_full_name) <> '' THEN
      UPDATE public.user_roles SET full_name = trim(_full_name) WHERE user_id = v_uid AND (full_name IS NULL OR full_name = '');
    END IF;
    RETURN v_existing;
  END IF;

  INSERT INTO public.user_roles (user_id, role, full_name)
  VALUES (v_uid, _role, NULLIF(trim(COALESCE(_full_name, '')), ''))
  ON CONFLICT (user_id) DO NOTHING;

  SELECT role INTO v_existing FROM public.user_roles WHERE user_id = v_uid;
  RETURN v_existing;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_initial_role(public.app_role, TEXT) TO authenticated;

-- 2. Add join_code to classes
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS join_code TEXT;

UPDATE public.classes
SET join_code = upper(substr(md5(id::text || random()::text), 1, 6))
WHERE join_code IS NULL OR trim(join_code) = '';

CREATE UNIQUE INDEX IF NOT EXISTS classes_join_code_unique_idx
  ON public.classes (upper(join_code));

-- 3. Add student_user_id and status to class_students
ALTER TABLE public.class_students
  ADD COLUMN IF NOT EXISTS student_user_id UUID,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- 4. Add student_user_id to quiz_submissions
ALTER TABLE public.quiz_submissions
  ADD COLUMN IF NOT EXISTS student_user_id UUID;

-- 5. Helper function to check if current user is enrolled in or invited to a class
CREATE OR REPLACE FUNCTION public.is_student_in_class(_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_students cs
    WHERE cs.class_id = _class_id
      AND (
        cs.student_user_id = auth.uid()
        OR (
          cs.student_email IS NOT NULL
          AND lower(cs.student_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_student_in_class(UUID) TO authenticated;

-- Allow enrolled/invited students to read their classes
DROP POLICY IF EXISTS "Students can read enrolled classes" ON public.classes;
CREATE POLICY "Students can read enrolled classes"
  ON public.classes
  FOR SELECT
  TO authenticated
  USING (public.is_student_in_class(id));

-- Allow students to read their own class_students memberships / invitations
DROP POLICY IF EXISTS "Students can read own memberships" ON public.class_students;
CREATE POLICY "Students can read own memberships"
  ON public.class_students
  FOR SELECT
  TO authenticated
  USING (
    student_user_id = auth.uid()
    OR (
      student_email IS NOT NULL
      AND lower(student_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  );

-- Allow students to accept their own invitations (update student_user_id & status)
DROP POLICY IF EXISTS "Students can accept own invitations" ON public.class_students;
CREATE POLICY "Students can accept own invitations"
  ON public.class_students
  FOR UPDATE
  TO authenticated
  USING (
    student_user_id = auth.uid()
    OR (
      student_email IS NOT NULL
      AND lower(student_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  )
  WITH CHECK (
    student_user_id = auth.uid()
  );

-- Allow students to read their own quiz submissions (for personal report)
DROP POLICY IF EXISTS "Students can read own submissions" ON public.quiz_submissions;
CREATE POLICY "Students can read own submissions"
  ON public.quiz_submissions
  FOR SELECT
  TO authenticated
  USING (
    student_user_id = auth.uid()
    OR (
      student_email IS NOT NULL
      AND lower(student_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  );

-- RPC for a student to join a class by join_code
CREATE OR REPLACE FUNCTION public.join_class_by_code(_join_code TEXT, _student_name TEXT DEFAULT NULL)
RETURNS TABLE (class_id UUID, class_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(COALESCE(auth.jwt() ->> 'email', ''));
  v_class public.classes%ROWTYPE;
  v_name TEXT;
  v_existing_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Πρέπει να συνδεθείς για να εγγραφείς σε τάξη.';
  END IF;

  SELECT * INTO v_class
  FROM public.classes
  WHERE upper(join_code) = upper(trim(_join_code))
  LIMIT 1;

  IF v_class.id IS NULL THEN
    RAISE EXCEPTION 'Δεν βρέθηκε τάξη με αυτόν τον κωδικό.';
  END IF;

  v_name := NULLIF(trim(COALESCE(_student_name, '')), '');
  IF v_name IS NULL THEN
    SELECT full_name INTO v_name FROM public.user_roles WHERE user_id = v_uid;
  END IF;
  IF v_name IS NULL OR v_name = '' THEN
    v_name := COALESCE(NULLIF(split_part(v_email, '@', 1), ''), 'Μαθητής');
  END IF;

  SELECT id INTO v_existing_id
  FROM public.class_students
  WHERE public.class_students.class_id = v_class.id
    AND (
      student_user_id = v_uid
      OR (v_email <> '' AND student_email IS NOT NULL AND lower(student_email) = v_email)
    )
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.class_students
    SET student_user_id = v_uid,
        status = 'active',
        student_name = COALESCE(NULLIF(student_name, ''), v_name),
        student_email = COALESCE(student_email, NULLIF(v_email, ''))
    WHERE id = v_existing_id;
  ELSE
    INSERT INTO public.class_students (class_id, teacher_id, student_name, student_email, student_user_id, status)
    VALUES (v_class.id, v_class.teacher_id, v_name, NULLIF(v_email, ''), v_uid, 'active');
  END IF;

  RETURN QUERY SELECT v_class.id, v_class.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_class_by_code(TEXT, TEXT) TO authenticated;
