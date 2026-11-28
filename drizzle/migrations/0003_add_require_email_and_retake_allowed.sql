ALTER TABLE public.quizzes
  ADD COLUMN IF NOT EXISTS require_student_email boolean NOT NULL DEFAULT true;

ALTER TABLE public.quiz_submissions
  ADD COLUMN IF NOT EXISTS retake_allowed boolean NOT NULL DEFAULT false;

GRANT UPDATE ON public.quiz_submissions TO authenticated;

CREATE POLICY "Teachers update submissions for own quizzes"
  ON public.quiz_submissions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_submissions.quiz_id
        AND q.teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_submissions.quiz_id
        AND q.teacher_id = auth.uid()
    )
  );