import { createFileRoute } from "@tanstack/react-router";
import { QuizEditor } from "@/components/QuizEditor";

export const Route = createFileRoute("/_authenticated/quizzes/new")({
  head: () => ({
    meta: [
      { title: "Νέο Quiz — EduQuizzes" },
      { name: "description", content: "Δημιούργησε νέο quiz χειροκίνητα ή με AI στο EduQuizzes." },
      { property: "og:title", content: "Νέο Quiz — EduQuizzes" },
      { property: "og:description", content: "Δημιούργησε νέο quiz χειροκίνητα ή με AI στο EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewQuizPage,
});

function NewQuizPage() {
  const { user } = Route.useRouteContext();
  return <QuizEditor teacherId={user.id} />;
}