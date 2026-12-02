import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Trash2, Copy, Users, TrendingUp, Award, RotateCcw, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { exportSubmissionsToClassroomCsv } from "@/lib/quiz-types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/quizzes/$quizId/results")({
  head: () => ({
    meta: [
      { title: "Αποτελέσματα Quiz — EduQuizzes" },
      { name: "description", content: "Αναλυτικά αποτελέσματα μαθητών ανά quiz στο EduQuizzes." },
      { property: "og:title", content: "Αποτελέσματα Quiz — EduQuizzes" },
      { property: "og:description", content: "Αναλυτικά αποτελέσματα μαθητών ανά quiz στο EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: QuizResultsPage,
});

function QuizResultsPage() {
  const { user } = Route.useRouteContext();
  const { quizId } = Route.useParams();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["quiz-results", quizId, user.id],
    queryFn: async () => {
      const [quizRes, subsRes] = await Promise.all([
        supabase.from("quizzes").select("*").eq("id", quizId).eq("teacher_id", user.id).single(),
        supabase
          .from("quiz_submissions")
          .select("*")
          .eq("quiz_id", quizId)
          .order("submitted_at", { ascending: false }),
      ]);
      if (quizRes.error) throw quizRes.error;
      if (subsRes.error) throw subsRes.error;
      return { quiz: quizRes.data, submissions: subsRes.data ?? [] };
    },
  });

  const deleteSubmission = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("quiz_submissions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quiz-results", quizId] });
      toast.success("Η υποβολή διαγράφηκε.");
    },
  });

  const toggleRetake = useMutation({
    mutationFn: async ({ id, allow }: { id: string; allow: boolean }) => {
      const { error } = await supabase
        .from("quiz_submissions")
        .update({ retake_allowed: allow })
        .eq("id", id);
      if (error) throw error;
      return allow;
    },
    onSuccess: (allow) => {
      queryClient.invalidateQueries({ queryKey: ["quiz-results", quizId] });
      toast.success(
        allow
          ? "Δόθηκε ξανά δικαίωμα στον μαθητή να κάνει το quiz!"
          : "Ανακλήθηκε το δικαίωμα επανάληψης.",
      );
    },
    onError: () => toast.error("Αποτυχία ενημέρωσης δικαιώματος επανάληψης."),
  });

  if (isLoading || !data) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Φόρτωση αποτελεσμάτων...</div>;
  }

  const { quiz, submissions } = data;
  const avgPct =
    submissions.length > 0
      ? Math.round(submissions.reduce((sum, s) => sum + s.percentage, 0) / submissions.length)
      : 0;
  const highestPct =
    submissions.length > 0 ? Math.max(...submissions.map((s) => s.percentage)) : 0;

  function handleExportCsv() {
    const csv = exportSubmissionsToClassroomCsv(quiz.title, submissions);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${quiz.share_code}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Το αρχείο CSV κατέβηκε!");
  }

  function copyLink() {
    navigator.clipboard.writeText(`${window.location.origin}/q/${quiz.share_code}`);
    toast.success("Ο σύνδεσμος αντιγράφηκε!");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" asChild className="-ml-2">
            <Link to="/dashboard">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Πίσω στο Dashboard
            </Link>
          </Button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{quiz.title}</h1>
          <p className="text-sm text-muted-foreground">Αποτελέσματα και βαθμολογίες ανά μαθητή</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Copy className="mr-1.5 h-4 w-4" />
            Αντιγραφή Link
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Εκτύπωση / PDF Report
          </Button>
          <Button size="sm" disabled={submissions.length === 0} onClick={handleExportCsv}>
            <Download className="mr-1.5 h-4 w-4" />
            Εξαγωγή CSV (Classroom)
          </Button>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Μαθητές</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{submissions.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Μέσος Όρος</span>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{avgPct}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Υψηλότερη Επίδοση</span>
            <Award className="h-4 w-4 text-success" />
          </div>
          <p className="mt-2 text-2xl font-bold">{highestPct}%</p>
        </div>
      </div>

      {submissions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <p className="font-medium">Δεν υπάρχουν ακόμα υποβολές μαθητών.</p>
          <p className="text-sm text-muted-foreground">
            Στείλε τον σύνδεσμο του quiz στους μαθητές σου για να δεις τα αποτελέσματά τους εδώ.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Μαθητής</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Βαθμολογία</TableHead>
                <TableHead>Ποσοστό</TableHead>
                <TableHead>Ημερομηνία</TableHead>
                <TableHead>Επανάληψη</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.map((sub) => (
                <TableRow key={sub.id}>
                  <TableCell className="font-medium">{sub.student_name}</TableCell>
                  <TableCell className="text-muted-foreground">{sub.student_email || "—"}</TableCell>
                  <TableCell>
                    {sub.score} / {sub.max_score}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        sub.percentage >= 70
                          ? "default"
                          : sub.percentage >= 50
                            ? "secondary"
                            : "destructive"
                      }
                    >
                      {sub.percentage}%
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(sub.submitted_at).toLocaleString("el-GR")}
                  </TableCell>
                  <TableCell>
                    {sub.student_email ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={sub.retake_allowed ? "secondary" : "outline"}
                        disabled={toggleRetake.isPending}
                        onClick={() =>
                          toggleRetake.mutate({ id: sub.id, allow: !sub.retake_allowed })
                        }
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        {sub.retake_allowed ? "Επιτρέπεται" : "Δώσε ξανά δικαίωμα"}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">Χωρίς email</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Διαγραφή υποβολής"
                      onClick={() => deleteSubmission.mutate(sub.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}