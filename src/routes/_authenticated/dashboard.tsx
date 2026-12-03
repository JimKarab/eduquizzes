import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PlusCircle,
  Copy,
  BarChart3,
  Pencil,
  Trash2,
  ExternalLink,
  BookOpen,
  Users,
  CheckCircle2,
  TrendingUp,
  Tags,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teacherQuizzes, teacherClasses, teacherSubmissions } from "@/lib/account-data";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { normalizeQuizTags, matchesQuizTag } from "@/lib/quiz-tags";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard Καθηγητή — EduQuizzes" },
      { name: "description", content: "Διαχείριση quiz, τάξεων και αποτελεσμάτων μαθητών στο EduQuizzes." },
      { property: "og:title", content: "Dashboard Καθηγητή — EduQuizzes" },
      { property: "og:description", content: "Διαχείριση quiz, τάξεων και αποτελεσμάτων μαθητών στο EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [tagFilter, setTagFilter] = useState("all");

  const { data, isLoading } = useQuery({
    queryKey: ["teacher-dashboard", user.id],
    queryFn: async () => {
      const [quizzesRes, classesRes, submissionsRes] = await Promise.all([
        teacherQuizzes(user.id),
        teacherClasses(user.id),
        teacherSubmissions(user.id),
      ]);

      if (quizzesRes.error) throw quizzesRes.error;
      if (classesRes.error) throw classesRes.error;
      if (submissionsRes.error) throw submissionsRes.error;

      return {
        quizzes: quizzesRes.data ?? [],
        classCount: classesRes.data?.length ?? 0,
        submissions: submissionsRes.data ?? [],
      };
    },
  });

  const togglePublish = useMutation({
    mutationFn: async ({ id, is_published }: { id: string; is_published: boolean }) => {
      const { error } = await supabase.from("quizzes").update({ is_published }).eq("id", id).eq("teacher_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
      toast.success("Η κατάσταση δημοσίευσης ενημερώθηκε.");
    },
    onError: () => toast.error("Αποτυχία ενημέρωσης κατάστασης."),
  });

  const deleteQuiz = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("quizzes").delete().eq("id", id).eq("teacher_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
      toast.success("Το quiz διαγράφηκε.");
    },
    onError: () => toast.error("Αποτυχία διαγραφής quiz."),
  });

  function copyQuizLink(shareCode: string) {
    const url = `${window.location.origin}/q/${shareCode}`;
    navigator.clipboard.writeText(url);
    toast.success("Ο σύνδεσμος του quiz αντιγράφηκε!");
  }

  function shareToGoogleClassroom(shareCode: string, title: string) {
    const url = `${window.location.origin}/q/${shareCode}`;
    const classroomUrl = `https://classroom.google.com/share?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`;
    window.open(classroomUrl, "_blank", "noopener,noreferrer");
  }

  const quizzes = data?.quizzes ?? [];
  const availableTags = normalizeQuizTags(quizzes.flatMap((quiz) => quiz.tags)).sort((a, b) => a.localeCompare(b, "el"));
  const visibleQuizzes = quizzes.filter((quiz) =>
    tagFilter === "all" || (tagFilter === "untagged" ? quiz.tags.length === 0 : matchesQuizTag(quiz.tags, tagFilter.slice(4))),
  );
  const submissions = data?.submissions ?? [];
  const avgScore =
    submissions.length > 0
      ? Math.round(submissions.reduce((acc, s) => acc + s.percentage, 0) / submissions.length)
      : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Dashboard Καθηγητή</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Διαχειρίσου τα quiz σου, στείλε συνδέσμους στους μαθητές και παρακολούθησε τις επιδόσεις.
          </p>
        </div>
        <Button asChild>
          <Link to="/quizzes/new">
            <PlusCircle className="mr-2 h-4 w-4" />
            Νέο Quiz
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
            <span>Σύνολο Quiz</span>
            <BookOpen className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{quizzes.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
            <span>Τάξεις</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{data?.classCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
            <span>Υποβολές Μαθητών</span>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </div>
          <p className="mt-2 text-2xl font-bold">{submissions.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
            <span>Μέσος Όρος</span>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{avgScore}%</p>
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold">Τα Quiz μου <span className="text-sm font-normal text-muted-foreground">({visibleQuizzes.length})</span></h2>
          <div className="flex items-center gap-2">
            <Tags className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Select value={tagFilter} onValueChange={setTagFilter}>
              <SelectTrigger className="w-full sm:w-64" aria-label="Φίλτρο ετικέτας">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Όλες οι ετικέτες</SelectItem>
                <SelectItem value="untagged">Χωρίς ετικέτες</SelectItem>
                {availableTags.map((tag) => <SelectItem key={tag} value={`tag:${tag}`}>{tag}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Φόρτωση quiz...
          </div>
        ) : quizzes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-3">
            <p className="text-base font-medium">Δεν έχεις δημιουργήσει ακόμη κάποιο quiz.</p>
            <p className="text-sm text-muted-foreground">
              Φτιάξε το πρώτο σου quiz χειροκίνητα ή με τη βοήθεια του AI.
            </p>
            <Button asChild>
              <Link to="/quizzes/new">
                <PlusCircle className="mr-2 h-4 w-4" />
                Δημιουργία πρώτου Quiz
              </Link>
            </Button>
          </div>
        ) : visibleQuizzes.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-muted-foreground">Δεν υπάρχουν quiz με αυτή την ετικέτα.</p>
            <Button variant="outline" onClick={() => setTagFilter("all")}>Όλα τα quiz</Button>
          </div>
        ) : (
          <div className="grid gap-4">
            {visibleQuizzes.map((quiz) => {
              const subCount = submissions.filter((s) => s.quiz_id === quiz.id).length;
              const className =
                quiz.classes && typeof quiz.classes === "object" && "name" in quiz.classes
                  ? (quiz.classes as { name: string }).name
                  : null;

              return (
                <div
                  key={quiz.id}
                  className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold truncate">{quiz.title}</h3>
                      <Badge variant={quiz.is_published ? "default" : "secondary"}>
                        {quiz.is_published ? "Ενεργό" : "Πρόχειρο"}
                      </Badge>
                      {className ? <Badge variant="outline">{className}</Badge> : null}
                    </div>
                    {quiz.description ? (
                      <p className="text-sm text-muted-foreground line-clamp-1">{quiz.description}</p>
                    ) : null}
                    {quiz.tags.length > 0 && <div className="flex flex-wrap gap-1.5">
                      {quiz.tags.map((tag) => <Badge key={tag} variant="secondary" className="max-w-full whitespace-normal break-words">{tag}</Badge>)}
                    </div>}
                    <p className="text-xs text-muted-foreground">
                      Κωδικός: <span className="font-mono font-medium text-foreground">{quiz.share_code}</span> ·{" "}
                      {subCount} {subCount === 1 ? "υποβολή" : "υποβολές"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 mr-1">
                      <Switch
                        checked={quiz.is_published}
                        onCheckedChange={(checked) =>
                          togglePublish.mutate({ id: quiz.id, is_published: checked })
                        }
                        aria-label="Ενεργοποίηση quiz"
                      />
                    </div>
                    <Button variant="outline" size="sm" onClick={() => copyQuizLink(quiz.share_code)}>
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Link
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => shareToGoogleClassroom(quiz.share_code, quiz.title)}
                    >
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Classroom
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/quizzes/$quizId/results" params={{ quizId: quiz.id }}>
                        <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
                        Αποτελέσματα
                      </Link>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/quizzes/$quizId/edit" params={{ quizId: quiz.id }}>
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Επεξεργασία
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Διαγραφή quiz"
                      onClick={() => deleteQuiz.mutate(quiz.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}