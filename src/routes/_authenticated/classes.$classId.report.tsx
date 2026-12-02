import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Printer, Users, BarChart3, FileText, Award } from "lucide-react";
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

export const Route = createFileRoute("/_authenticated/classes/$classId/report")({
  head: () => ({
    meta: [
      { title: "Report Τάξης — EduQuizzes" },
      { name: "description", content: "Συγκεντρωτική αναφορά επιδόσεων ανά τάξη και quiz στο EduQuizzes." },
      { property: "og:title", content: "Report Τάξης — EduQuizzes" },
      { property: "og:description", content: "Συγκεντρωτική αναφορά επιδόσεων ανά τάξη και quiz στο EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClassReportPage,
});

function ClassReportPage() {
  const { user } = Route.useRouteContext();
  const { classId } = Route.useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["class-report", classId, user.id],
    queryFn: async () => {
      const [classRes, studentsRes, quizzesRes] = await Promise.all([
        supabase.from("classes").select("*").eq("id", classId).eq("teacher_id", user.id).single(),
        supabase.from("class_students").select("*").eq("class_id", classId).eq("teacher_id", user.id).order("student_name"),
        supabase.from("quizzes").select("*").eq("class_id", classId).eq("teacher_id", user.id).order("created_at", { ascending: true }),
      ]);
      if (classRes.error) throw classRes.error;
      if (studentsRes.error) throw studentsRes.error;
      if (quizzesRes.error) throw quizzesRes.error;

      const quizzes = quizzesRes.data ?? [];
      const quizIds = quizzes.map((q) => q.id);
      let submissions: Array<{
        id: string;
        quiz_id: string;
        student_name: string;
        student_email: string | null;
        score: number;
        max_score: number;
        percentage: number;
        submitted_at: string;
      }> = [];

      if (quizIds.length > 0) {
        const { data: subsData, error: subsErr } = await supabase
          .from("quiz_submissions")
          .select("id, quiz_id, student_name, student_email, score, max_score, percentage, submitted_at")
          .in("quiz_id", quizIds)
          .order("submitted_at", { ascending: false });
        if (subsErr) throw subsErr;
        submissions = subsData ?? [];
      }

      return {
        cls: classRes.data,
        students: studentsRes.data ?? [],
        quizzes,
        submissions,
      };
    },
  });

  if (isLoading || !data) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Φόρτωση report τάξης...</div>;
  }

  const { cls, students, quizzes, submissions } = data;

  // Build unified student list (enrolled students + any student who submitted)
  type StudentRow = { key: string; name: string; email: string | null };
  const rowMap = new Map<string, StudentRow>();
  for (const st of students) {
    const key = (st.student_email?.trim().toLowerCase() || st.student_name.trim().toLowerCase());
    if (!rowMap.has(key)) {
      rowMap.set(key, { key, name: st.student_name, email: st.student_email });
    }
  }
  for (const sub of submissions) {
    const key = (sub.student_email?.trim().toLowerCase() || sub.student_name.trim().toLowerCase());
    if (!rowMap.has(key)) {
      rowMap.set(key, { key, name: sub.student_name, email: sub.student_email });
    }
  }
  const studentRows = Array.from(rowMap.values()).sort((a, b) => a.name.localeCompare(b.name, "el"));

  // Map latest submission per (studentKey, quizId)
  const subMap = new Map<string, { score: number; max_score: number; percentage: number }>();
  for (const sub of submissions) {
    const sKey = (sub.student_email?.trim().toLowerCase() || sub.student_name.trim().toLowerCase());
    const k = `${sKey}::${sub.quiz_id}`;
    if (!subMap.has(k)) {
      subMap.set(k, sub);
    }
  }

  const classAvg =
    submissions.length > 0
      ? Math.round(submissions.reduce((sum, s) => sum + s.percentage, 0) / submissions.length)
      : 0;
  const passRate =
    submissions.length > 0
      ? Math.round((submissions.filter((s) => s.percentage >= 50).length / submissions.length) * 100)
      : 0;

  function handleExportCsv() {
    const header = ["Μαθητής", "Email", ...quizzes.map((q) => q.title), "Μέσος Όρος (%)"];
    const csvRows = studentRows.map((st) => {
      const pcts: number[] = [];
      const cols = quizzes.map((q) => {
        const sub = subMap.get(`${st.key}::${q.id}`);
        if (!sub) return "—";
        pcts.push(sub.percentage);
        return `${sub.score}/${sub.max_score} (${sub.percentage}%)`;
      });
      const avg = pcts.length > 0 ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
      return [
        `"${st.name.replace(/"/g, '""')}"`,
        `"${(st.email ?? "").replace(/"/g, '""')}"`,
        ...cols.map((c) => `"${c}"`),
        pcts.length > 0 ? String(avg) : "—",
      ].join(",");
    });
    const csv = "\uFEFF" + [header.map((h) => `"${h.replace(/"/g, '""')}"`).join(","), ...csvRows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `class-report-${cls.join_code ?? cls.id.slice(0, 6)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Το report τάξης κατέβηκε σε CSV!");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" asChild className="-ml-2 print:hidden">
            <Link to="/classes">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Πίσω στις Τάξεις
            </Link>
          </Button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Report Τάξης: {cls.name}</h1>
          <p className="text-sm text-muted-foreground">
            {[cls.section, cls.subject].filter(Boolean).join(" · ") || "Συγκεντρωτική αναφορά επιδόσεων"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Εκτύπωση / PDF
          </Button>
          <Button size="sm" disabled={studentRows.length === 0} onClick={handleExportCsv}>
            <Download className="mr-1.5 h-4 w-4" />
            Εξαγωγή CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Μαθητές</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{studentRows.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Quiz Τάξης</span>
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{quizzes.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Μέσος Όρος Τάξης</span>
            <BarChart3 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{classAvg}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Επιτυχία (≥50%)</span>
            <Award className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold">{passRate}%</p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        {studentRows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Δεν υπάρχουν μαθητές ή υποβολές σε αυτή την τάξη ακόμα.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Μαθητής</TableHead>
                {quizzes.map((q) => (
                  <TableHead key={q.id} className="whitespace-nowrap">
                    {q.title}
                  </TableHead>
                ))}
                <TableHead className="text-right">Μέσος Όρος</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {studentRows.map((st) => {
                const pcts: number[] = [];
                return (
                  <TableRow key={st.key}>
                    <TableCell>
                      <p className="font-medium">{st.name}</p>
                      {st.email ? <p className="text-xs text-muted-foreground">{st.email}</p> : null}
                    </TableCell>
                    {quizzes.map((q) => {
                      const sub = subMap.get(`${st.key}::${q.id}`);
                      if (sub) pcts.push(sub.percentage);
                      return (
                        <TableCell key={q.id}>
                          {sub ? (
                            <span className="text-sm">
                              {sub.score}/{sub.max_score}{" "}
                              <span className="text-xs text-muted-foreground">({sub.percentage}%)</span>
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-right">
                      {pcts.length > 0 ? (
                        <Badge
                          variant={
                            Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) >= 50
                              ? "default"
                              : "destructive"
                          }
                        >
                          {Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length)}%
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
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