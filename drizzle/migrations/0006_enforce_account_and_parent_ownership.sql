DROP POLICY IF EXISTS "Students can accept own invitations" ON public.class_students;
DROP POLICY IF EXISTS "Students can read own submissions" ON public.quiz_submissions;
CREATE POLICY "Students can read own submissions" ON public.quiz_submissions FOR SELECT TO authenticated USING (student_user_id = auth.uid());
DROP POLICY IF EXISTS "Anyone can submit to a published quiz" ON public.quiz_submissions;
REVOKE INSERT ON public.quiz_submissions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.accept_class_invitation(_membership_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Απαιτείται σύνδεση.'; END IF;
 UPDATE public.class_students SET student_user_id = auth.uid(), status = 'active'
 WHERE id = _membership_id AND (student_user_id = auth.uid() OR (student_user_id IS NULL AND lower(student_email) = lower(auth.jwt() ->> 'email')));
 IF NOT FOUND THEN RAISE EXCEPTION 'Η πρόσκληση δεν ανήκει στον λογαριασμό σου.'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_class_invitation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_class_invitation(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_parent_owner() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id uuid;
BEGIN
 IF TG_TABLE_NAME = 'quiz_questions' THEN
  SELECT teacher_id INTO owner_id FROM public.quizzes WHERE id = NEW.quiz_id;
 ELSIF TG_TABLE_NAME = 'class_students' THEN
  SELECT teacher_id INTO owner_id FROM public.classes WHERE id = NEW.class_id;
 ELSIF TG_TABLE_NAME = 'quizzes' THEN
  IF NEW.class_id IS NULL THEN RETURN NEW; END IF;
  SELECT teacher_id INTO owner_id FROM public.classes WHERE id = NEW.class_id;
 END IF;
 IF owner_id IS NULL OR owner_id <> NEW.teacher_id THEN RAISE EXCEPTION 'Ο καθηγητής δεν συμφωνεί με τον ιδιοκτήτη της τάξης ή του quiz.'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER validate_question_owner BEFORE INSERT OR UPDATE ON public.quiz_questions FOR EACH ROW EXECUTE FUNCTION public.validate_parent_owner();
CREATE TRIGGER validate_membership_owner BEFORE INSERT OR UPDATE ON public.class_students FOR EACH ROW EXECUTE FUNCTION public.validate_parent_owner();
CREATE TRIGGER validate_quiz_class_owner BEFORE INSERT OR UPDATE ON public.quizzes FOR EACH ROW EXECUTE FUNCTION public.validate_parent_owner();

COMMENT ON TABLE public.teachers IS 'One private teacher card per auth account; quizzes/classes reference the account UUID via teacher_id.';
COMMENT ON TABLE public.students IS 'One student card per auth account; memberships and submissions use student_user_id for verified ownership.';
