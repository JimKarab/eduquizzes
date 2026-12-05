import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { QuizEditor } from "@/components/QuizEditor";
import { parseQuizMaterials } from "@/lib/quiz-materials";
import type {
  QuestionType,
  QuizQuestionDraft,
  MatchingPair,
  ImageMatchingPair,
  ImagePin,
} from "@/lib/quiz-types";

export const Route = createFileRoute("/_authenticated/quizzes/$quizId/edit")({
  head: () => ({
    meta: [
      { title: "Επεξεργασία Quiz — EduQuizzes" },
      { name: "description", content: "Επεξεργασία ερωτήσεων και ρυθμίσεων quiz στο EduQuizzes." },
      { property: "og:title", content: "Επεξεργασία Quiz — EduQuizzes" },
      { property: "og:description", content: "Επεξεργασία ερωτήσεων και ρυθμίσεων quiz στο EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EditQuizPage,
});

function EditQuizPage() {
  const { quizId } = Route.useParams();
  const { user } = Route.useRouteContext();

  const { data, isLoading } = useQuery({
    queryKey: ["quiz-edit", quizId, user.id],
    queryFn: async () => {
      const [quizRes, qRes] = await Promise.all([
        supabase.from("quizzes").select("*").eq("id", quizId).eq("teacher_id", user.id).single(),
        supabase.from("quiz_questions").select("*").eq("quiz_id", quizId).eq("teacher_id", user.id).order("position"),
      ]);
      if (quizRes.error) throw quizRes.error;
      if (qRes.error) throw qRes.error;
      return { quiz: quizRes.data, questions: qRes.data ?? [] };
    },
  });

  if (isLoading || !data) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Φόρτωση quiz...</div>;
  }

  const mappedQuestions: QuizQuestionDraft[] = data.questions.map((q) => ({
    id: q.id,
    question_type: q.question_type as QuestionType,
    prompt: q.prompt,
    image_url: q.image_url ?? null,
    allow_multiple_matches: q.allow_multiple_matches ?? false,
    options: (q.options as unknown as string[] | MatchingPair[] | ImageMatchingPair[] | ImagePin[]) ?? [],
    correct_answer: q.correct_answer as unknown as string | boolean | Record<string, string>,
    points: q.points,
    position: q.position,
  }));

  return (
    <QuizEditor
      teacherId={user.id}
      quizId={quizId}
      initialTitle={data.quiz.title}
      initialDescription={data.quiz.description ?? ""}
      initialClassId={data.quiz.class_id}
      initialPublished={data.quiz.is_published}
      initialRequireStudentEmail={data.quiz.require_student_email}
      initialTags={data.quiz.tags}
      initialMaterials={parseQuizMaterials(data.quiz.introductory_materials)}
      initialMaterialsEnabled={data.quiz.materials_enabled}
      initialQuestions={mappedQuestions}
    />
  );
}