import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, KeyRound, CheckCircle2, ArrowRight, MailCheck, FileBarChart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/student")({
  head: () => ({
    meta: [
      { title: "Οι Τάξεις μου — EduQuiz" },
      { name: "description", content: "Πύλη μαθητή: εγγραφή σε τάξεις με κωδικό ή πρόσκληση και πρόσβαση σε quiz." },
      { property: "og:title", content: "Οι Τάξεις μου — EduQuiz" },
      { property: "og:description", content: "Πύλη μαθητή: εγγραφή σε τάξεις με κωδικό ή πρόσκληση και πρόσβαση σε quiz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudentPortalPage,
});

function StudentPortalPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [joinCode, setJoinCode] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["student-portal", user.id],
    queryFn: async () => {
      const [membershipsRes, classesRes, subsRes] = await Promise.all([
        supabase.from("class_students").select("*"),
        supabase.from("classes").select("*").order("created_at", { ascending: false }),
        supabase
          .from("quiz_submissions")
          .select("id, quiz_id, score, max_score, percentage, submitted_at")
          .order("submitted_at", { ascending: false }),
      ]);

      if (membershipsRes.error) throw membershipsRes.error;
      if (classesRes.error) throw classesRes.error;
      if (subsRes.error) throw subsRes.error;

      const classIds = (classesRes.data ?? []).map((c) => c.id);
      let quizzes: Array<{
        id: string;
        class_id: string | null;
        title: string;
        description: string | null;
        share_code: string;
      }> = [];

      if (classIds.length > 0) {
        const { data: qData, error: qErr } = await supabase
          .from("quizzes")
          .select("id, class_id, title, description, share_code")
          .in("class_id", classIds)
          .eq("is_published", true)
          .order("created_at", { ascending: false });
        if (qErr) throw qErr;
        quizzes = qData ?? [];
      }

      return {
        memberships: membershipsRes.data ?? [],
        classes: classesRes.data ?? [],
        quizzes,
        submissions: subsRes.data ?? [],
      };
    },
  });

  const joinByCode = useMutation({
    mutationFn: async () => {
      const code = joinCode.trim().toUpperCase();
      if (!code) throw new Error("Πληκτρολόγησε τον κωδικό τάξης.");
      const { data: res, error } = await supabase.rpc("join_class_by_code", {
        _join_code: code,
      });
      if (error) throw error;
      return Array.isArray(res) ? res[0] : null;
    },
    onSuccess: (joined) => {
      queryClient.invalidateQueries({ queryKey: ["student-portal"] });
      setJoinCode("");
      toast.success(`Εγγράφηκες στην τάξη ${joined?.class_name ?? ""}!`);
    },
    onError: (err: Error) => toast.error(err.message || "Δεν βρέθηκε τάξη με αυτόν τον κωδικό."),
  });

  const acceptInvitation = useMutation({
    mutationFn: async (membershipId: string) => {
      const { error } = await supabase
        .from("class_students")
        .update({ student_user_id: user.id, status: "active" })
        .eq("id", membershipId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["student-portal"] });
      toast.success("Αποδέχτηκες την πρόσκληση στην τάξη!");
    },
    onError: () => toast.error("Αποτυχία αποδοχής πρόσκλησης."),
  });

  const classesById = new Map((data?.classes ?? []).map((c) => [c.id, c]));
  const pendingInvites = (data?.memberships ?? []).filter(
    (m) => m.status === "invited" || !m.student_user_id,
  );
  const activeClassIds = new Set(
    (data?.memberships ?? [])
      .filter((m) => m.status === "active" && m.student_user_id === user.id)
      .map((m) => m.class_id),
  );
  const activeClasses = (data?.classes ?? []).filter((c) => activeClassIds.has(c.id));

  const latestSubByQuiz = new Map<string, { score: number; max_score: number; percentage: number }>();
  for (const s of data?.submissions ?? []) {
    if (!latestSubByQuiz.has(s.quiz_id)) {
      latestSubByQuiz.set(s.quiz_id, s);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Οι Τάξεις μου</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Εγγράψου σε τάξη με κωδικό ή πρόσκληση και απάντησε στα διαθέσιμα quiz.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/student/report">
            <FileBarChart className="mr-2 h-4 w-4" />
            Το Report μου
          </Link>
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            joinByCode.mutate();
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <label htmlFor="join-code-input" className="text-sm font-medium flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-primary" />
              Εγγραφή με Κωδικό Τάξης
            </label>
            <Input
              id="join-code-input"
              placeholder="π.χ. AB12CD"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              className="uppercase tracking-widest font-mono"
            />
          </div>
          <Button type="submit" disabled={joinByCode.isPending}>
            {joinByCode.isPending ? "Εγγραφή..." : "Εγγραφή στην Τάξη"}
          </Button>
        </form>
      </div>

      {pendingInvites.length > 0 ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <MailCheck className="h-4 w-4 text-primary" />
            Προσκλήσεις σε Τάξεις ({pendingInvites.length})
          </h2>
          <div className="space-y-2">
            {pendingInvites.map((inv) => {
              const cls = classesById.get(inv.class_id);
              return (
                <div
                  key={inv.id}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border bg-card p-3"
                >
                  <div>
                    <p className="font-medium">{cls?.name ?? "Τάξη"}</p>
                    <p className="text-xs text-muted-foreground">
                      {[cls?.section, cls?.subject].filter(Boolean).join(" · ") || "Πρόσκληση καθηγητή"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={acceptInvitation.isPending}
                    onClick={() => acceptInvitation.mutate(inv.id)}
                  >
                    Αποδοχή Πρόσκλησης
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Φόρτωση τάξεων...
        </div>
      ) : activeClasses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <BookOpen className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="text-base font-medium">Δεν έχεις εγγραφεί ακόμα σε κάποια τάξη.</p>
          <p className="text-sm text-muted-foreground">
            Ζήτησε τον κωδικό τάξης ή τον σύνδεσμο πρόσκλησης από τον καθηγητή σου.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {activeClasses.map((cls) => {
            const classQuizzes = (data?.quizzes ?? []).filter((q) => q.class_id === cls.id);
            return (
              <div key={cls.id} className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div>
                  <h2 className="text-lg font-semibold">{cls.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {[cls.section, cls.subject].filter(Boolean).join(" · ") || "Τάξη EduQuiz"}
                  </p>
                </div>

                {classQuizzes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Δεν υπάρχουν δημοσιευμένα quiz σε αυτή την τάξη ακόμα.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {classQuizzes.map((q) => {
                      const sub = latestSubByQuiz.get(q.id);
                      return (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 p-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{q.title}</p>
                            {sub ? (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                <span className="text-xs text-muted-foreground">
                                  Βαθμός: {sub.score}/{sub.max_score} ({sub.percentage}%)
                                </span>
                              </div>
                            ) : (
                              <Badge variant="secondary" className="mt-1 text-[11px]">
                                Εκκρεμεί
                              </Badge>
                            )}
                          </div>
                          <Button asChild size="sm" variant={sub ? "outline" : "default"}>
                            <Link to="/q/$shareCode" params={{ shareCode: q.share_code }}>
                              {sub ? "Άνοιγμα" : "Ξεκίνα"}
                              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}