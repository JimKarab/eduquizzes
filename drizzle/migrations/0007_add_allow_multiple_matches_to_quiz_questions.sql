ALTER TABLE public.quiz_questions
ADD COLUMN IF NOT EXISTS allow_multiple_matches BOOLEAN NOT NULL DEFAULT false;