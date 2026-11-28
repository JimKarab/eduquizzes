DROP POLICY IF EXISTS "Public can view quiz images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated teachers can upload quiz images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated teachers can delete own quiz images" ON storage.objects;

CREATE POLICY "Teachers view own quiz images"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'quiz-images'
    AND (storage.foldername(name))[1] = (select auth.uid()::text)
  );

CREATE POLICY "Teachers upload own quiz images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'quiz-images'
    AND (storage.foldername(name))[1] = (select auth.uid()::text)
  );

CREATE POLICY "Teachers delete own quiz images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'quiz-images'
    AND (storage.foldername(name))[1] = (select auth.uid()::text)
  );