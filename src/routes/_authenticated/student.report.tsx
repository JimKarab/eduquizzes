import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Award, BarChart3, CheckCircle2, Download, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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

export const Route = createFileRoute("/_authenticated/student/report")({
  head: () => ({
    meta: [
      { title: "Το Report μου — EduQuiz" },
      { name: "description", content: "Προσωπική αναφορά επιδόσεων μαθητή σε όλα τα quiz του EduQuiz." },
      { property: "og:title", content: "Το Report μου — EduQuiz" },
      { property: "og:description", content: "Προσωπική αναφορά επιδόσεων μαθητή σε όλα τα quiz του EduQuiz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudentReportPage,
});

function StudentReportPage() {
  const { user } = Route.useRouteContext();

  const { data, isLoading } = useQuery({
    queryKey: ["student-personal-report", user.id],
    queryFn: async () => {
      const { data: subs, error: subsErr } = await supabase
        .from("quiz_submissions")
        .select("*, quizzes(id, title, share_code, class_id, classes(id, name))")
        .order("submitted_at", { ascending: false });

      if (subsErr) throw subsErr;
      return subs ?? [];
    },
  });

  const submissions = data ?? [];
  const totalCount = submissions.length;
  const avgPct =
    totalCount > 0
      ? Math.round(submissions.reduce((sum, s) => sum + s.percentage, 0) / totalCount)
      : 0;
  const bestPct = totalCount > 0 ? Math.max(...submissions.map((s) => s.percentage)) : 0;
  const passedCount = submissions.filter((s) => s.percentage >= 50).length;

  function handleExportCsv() {
    const header = ["Quiz", "Τάξη", "Βαθμός", "Μέγιστο", "Ποσοστό (%)", "Ημερομηνία"];
    const rows = submissions.map((s) => {
      const q = s.quizzes as { title?: string; classes?: { name?: string } | null } | null;
      return [
        `"${(q?.title ?? "Quiz").replace(/"/g, '""')}"`,
        `"${(q?.classes?.name ?? "—").replace(/"/g, '""')}"`,
        String(s.score),
        String(s.max_score),
        String(s.percentage),
        `"${new Date(s.submitted_at).toLocaleString("el-GR")}"`,
      ].join(",");
    });
    const csv = "\uFEFF" + [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-eduquiz-report.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Το προσωπικό σου report κατέβηκε σε CSV!");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" asChild className="-ml-2 print:hidden">
            <Link to="/student">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Πίσω στις Τάξεις μου
            </Link>
          </Button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Το Προσωπικό μου Report</h1>
          <p className="text-sm text-muted-foreground">
            Συγκεντρωτική εικόνα των επιδόσεών σου ({user.email})
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Εκτύπωση / PDF
          </Button>
          <Button size="sm" disabled={submissions.length === 0} onClick={handleExportCsv}>
            <Download className="mr-1.5 h-4 w-4" />
            Εξαγωγή CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Ολοκληρωμένα Quiz</span>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{totalCount}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Μέσος Όρος</span>
            <BarChart3 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{avgPct}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Καλύτερη Επίδοση</span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{bestPct}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Επιτυχημένα (≥50%)</span>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            {passedCount}/{totalCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Φόρτωση αναφοράς...</p>
        ) : submissions.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Δεν έχεις υποβάλει ακόμα κάποιο quiz.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quiz</TableHead>
                <TableHead>Τάξη</TableHead>
                <TableHead>Βαθμολογία</TableHead>
                <TableHead>Ποσοστό</TableHead>
                <TableHead>Ημερομηνία</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.map((s) => {
                const q = s.quizzes as { title?: string; classes?: { name?: string } | null } | null;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{q?.title ?? "Quiz"}</TableCell>
                    <TableCell className="text-muted-foreground">{q?.classes?.name ?? "—"}</TableCell>
                    <TableCell>
                      {s.score} / {s.max_score}
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.percentage >= 50 ? "default" : "destructive"}>
                        {s.percentage}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(s.submitted_at).toLocaleString("el-GR")}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}