ALTER TABLE public.quiz_questions
  ADD COLUMN IF NOT EXISTS image_url TEXT;

CREATE POLICY "Public can view quiz images"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'quiz-images');

CREATE POLICY "Authenticated teachers can upload quiz images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'quiz-images' AND auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated teachers can delete own quiz images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'quiz-images' AND owner = auth.uid());