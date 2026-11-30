-- 1. Dedicated teachers table
CREATE TABLE IF NOT EXISTS public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.teachers TO authenticated;
GRANT ALL ON public.teachers TO service_role;

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Teachers read own profile" ON public.teachers;
CREATE POLICY "Teachers read own profile"
  ON public.teachers
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Teachers insert own profile" ON public.teachers;
CREATE POLICY "Teachers insert own profile"
  ON public.teachers
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Teachers update own profile" ON public.teachers;
CREATE POLICY "Teachers update own profile"
  ON public.teachers
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2. Dedicated students table
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.students TO authenticated;
GRANT ALL ON public.students TO service_role;

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students read own profile" ON public.students;
CREATE POLICY "Students read own profile"
  ON public.students
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.class_students cs
      WHERE cs.student_user_id = public.students.user_id
        AND cs.teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Students insert own profile" ON public.students;
CREATE POLICY "Students insert own profile"
  ON public.students
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students update own profile" ON public.students;
CREATE POLICY "Students update own profile"
  ON public.students
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Backfill teachers & students from existing user_roles / quizzes / classes
INSERT INTO public.teachers (user_id, full_name)
SELECT ur.user_id, ur.full_name
FROM public.user_roles ur
WHERE ur.role = 'teacher'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.teachers (user_id)
SELECT DISTINCT teacher_id FROM public.quizzes
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.teachers (user_id)
SELECT DISTINCT teacher_id FROM public.classes
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.students (user_id, full_name)
SELECT ur.user_id, ur.full_name
FROM public.user_roles ur
WHERE ur.role = 'student'
ON CONFLICT (user_id) DO NOTHING;

-- 4. Update set_initial_role to automatically maintain teachers / students tables
CREATE OR REPLACE FUNCTION public.set_initial_role(_role public.app_role, _full_name TEXT DEFAULT NULL)
RETURNS public.app_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := NULLIF(lower(COALESCE(auth.jwt() ->> 'email', '')), '');
  v_name TEXT := NULLIF(trim(COALESCE(_full_name, '')), '');
  v_existing public.app_role;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role INTO v_existing FROM public.user_roles WHERE user_id = v_uid;

  IF v_existing IS NULL THEN
    INSERT INTO public.user_roles (user_id, role, full_name)
    VALUES (v_uid, _role, v_name)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT role INTO v_existing FROM public.user_roles WHERE user_id = v_uid;
  ELSIF v_name IS NOT NULL THEN
    UPDATE public.user_roles
    SET full_name = v_name
    WHERE user_id = v_uid AND (full_name IS NULL OR full_name = '');
  END IF;

  IF v_existing = 'teacher' THEN
    INSERT INTO public.teachers (user_id, full_name, email)
    VALUES (v_uid, v_name, v_email)
    ON CONFLICT (user_id) DO UPDATE
      SET full_name = COALESCE(NULLIF(public.teachers.full_name, ''), EXCLUDED.full_name),
          email = COALESCE(NULLIF(public.teachers.email, ''), EXCLUDED.email),
          updated_at = now();
  ELSIF v_existing = 'student' THEN
    INSERT INTO public.students (user_id, full_name, email)
    VALUES (v_uid, v_name, v_email)
    ON CONFLICT (user_id) DO UPDATE
      SET full_name = COALESCE(NULLIF(public.students.full_name, ''), EXCLUDED.full_name),
          email = COALESCE(NULLIF(public.students.email, ''), EXCLUDED.email),
          updated_at = now();
  END IF;

  RETURN v_existing;
END;
$$;

-- 5. Organization & performance indexes
CREATE INDEX IF NOT EXISTS idx_quizzes_teacher_id ON public.quizzes (teacher_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_class_id ON public.quizzes (class_id);
CREATE INDEX IF NOT EXISTS idx_classes_teacher_id ON public.classes (teacher_id);
CREATE INDEX IF NOT EXISTS idx_class_students_teacher_class ON public.class_students (teacher_id, class_id);
CREATE INDEX IF NOT EXISTS idx_class_students_student_user_id ON public.class_students (student_user_id);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_quiz_id ON public.quiz_submissions (quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_submissions_student_user_id ON public.quiz_submissions (student_user_id);
