import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CheckCircle2, XCircle, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandLogo } from "@/components/BrandLogo";
import {
  getAvailableMatchingChoices,
  QUESTION_TYPE_LABELS,
  type MatchingPair,
  type ImageMatchingPair,
  type ImagePin,
  type QuestionType,
} from "@/lib/quiz-types";
import { submitQuizAttemptFn } from "@/lib/quiz-submission.functions";
import { QuizQuestionImage } from "@/components/QuizQuestionImage";
import { QuizMaterialViewer } from "@/components/QuizMaterialViewer";
import { parseQuizMaterials } from "@/lib/quiz-materials";
import { ImagePinsStudent } from "@/components/ImagePinsStudent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/q/$shareCode")({
  head: () => ({
    meta: [
      { title: "Απάντηση Quiz — EduQuizzes" },
      { name: "description", content: "Συμπλήρωσε το quiz σου στο EduQuizzes." },
      { property: "og:title", content: "Απάντηση Quiz — EduQuizzes" },
      { property: "og:description", content: "Συμπλήρωσε το quiz σου στο EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudentQuizPage,
});

function StudentQuizPage() {
  const { shareCode } = Route.useParams();
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [answers, setAnswers] = useState<Record<string, unknown>>({});

  useEffect(() => {
    supabase.auth.getUser().then(({ data: authData }) => {
      const u = authData.user;
      if (!u) return;
      if (u.email) setStudentEmail((prev) => prev || u.email || "");
      const metaName =
        (u.user_metadata?.["full_name"] as string | undefined) ||
        (u.user_metadata?.["name"] as string | undefined);
      if (metaName) setStudentName((prev) => prev || metaName);
    });
  }, []);
  const [submittedResult, setSubmittedResult] = useState<{
    score: number;
    maxScore: number;
    percentage: number;
    results: Record<string, boolean>;
  } | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["public-quiz", shareCode],
    queryFn: async () => {
      const { data: quiz, error: qErr } = await supabase
        .from("quizzes")
        .select("*")
        .eq("share_code", shareCode)
        .eq("is_published", true)
        .maybeSingle();
      if (qErr) throw qErr;
      if (!quiz) return null;

      const { data: questions, error: qsErr } = await supabase
        .from("quiz_questions")
        .select("*")
        .eq("quiz_id", quiz.id)
        .order("position");
      if (qsErr) throw qsErr;
      return { quiz, questions: questions ?? [] };
    },
  });

  const matchingChoicesByQuestion = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const q of data?.questions ?? []) {
      if (q.question_type === "matching" && Array.isArray(q.options)) {
        const rights = Array.from(
          new Set((q.options as unknown as MatchingPair[]).map((p) => p.right).filter(Boolean)),
        );
        map[q.id] = [...rights].sort((a, b) => a.localeCompare(b, "el"));
      } else if (q.question_type === "image_matching" && Array.isArray(q.options)) {
        const labels = Array.from(
          new Set((q.options as unknown as ImageMatchingPair[]).map((p) => p.label).filter(Boolean)),
        );
        map[q.id] = [...labels].sort((a, b) => a.localeCompare(b, "el"));
      }
    }
    return map;
  }, [data]);

  const submitQuiz = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error("Το quiz δεν βρέθηκε.");
      if (!studentName.trim()) throw new Error("Συμπλήρωσε το ονοματεπώνυμό σου.");
      if (data.quiz.require_student_email && !studentEmail.trim()) {
        throw new Error("Συμπλήρωσε το email σου.");
      }

      return await submitQuizAttemptFn({
        data: {
          quizId: data.quiz.id,
          studentName: studentName.trim(),
          studentEmail: studentEmail.trim(),
          answers,
        },
      });
    },
    onSuccess: (graded) => {
      setSubmittedResult(graded);
      toast.success("Οι απαντήσεις σου καταχωρήθηκαν!");
    },
    onError: (err: Error) => toast.error(err.message || "Αποτυχία υποβολής."),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        Φόρτωση quiz...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="max-w-md text-center space-y-2">
          <h1 className="text-2xl font-bold">Το quiz δεν είναι διαθέσιμο</h1>
          <p className="text-sm text-muted-foreground">
            Ο σύνδεσμος μπορεί να είναι λανθασμένος ή ο καθηγητής να έχει απενεργοποιήσει προσωρινά το quiz.
          </p>
        </div>
      </div>
    );
  }

  const { quiz, questions } = data;

  return (
    <div className="min-h-screen bg-background text-foreground pb-16">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2.5 px-4">
          <BrandLogo compact />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <div className="rounded-2xl border border-border bg-card p-6 space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold">{quiz.title}</h1>
          {quiz.description ? <p className="text-sm text-muted-foreground">{quiz.description}</p> : null}
        </div>

        {quiz.materials_enabled && parseQuizMaterials(quiz.introductory_materials).length > 0 ? (
          <section aria-label="Βοηθητικό υλικό" className="space-y-5 border-y border-border py-5">
            <h2 className="text-lg font-semibold">Βοηθητικό υλικό</h2>
            {parseQuizMaterials(quiz.introductory_materials).map((material) => (
              <QuizMaterialViewer key={material.id} material={material} shareCode={shareCode} />
            ))}
          </section>
        ) : null}

        {submittedResult ? (
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Ολοκλήρωσες το quiz, {studentName}!</p>
              <p className="text-5xl font-bold text-primary">{submittedResult.percentage}%</p>
              <p className="text-sm text-muted-foreground">
                Βαθμολογία: {submittedResult.score} από {submittedResult.maxScore} μονάδες
              </p>
            </div>

            <div className="space-y-3 pt-2">
              {questions.map((q, idx) => {
                const ok = submittedResult.results[q.id];
                return (
                  <div
                    key={q.id}
                    className="flex items-start gap-3 rounded-xl border border-border bg-background p-4"
                  >
                    {ok ? (
                      <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 text-sm">
                      <p className="font-medium">
                        {idx + 1}. {q.prompt}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {ok ? "Σωστή απάντηση" : "Λάθος απάντηση"} ({q.points}{" "}
                        {q.points === 1 ? "μονάδα" : "μονάδες"})
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <form
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              submitQuiz.mutate();
            }}
          >
            <div className="rounded-xl border border-border bg-card p-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="st-fullname">Ονοματεπώνυμο Μαθητή *</Label>
                <Input
                  id="st-fullname"
                  required
                  placeholder="π.χ. Νίκος Γεωργίου"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-mail">
                  {quiz.require_student_email ? "Email Μαθητή *" : "Email (προαιρετικό)"}
                </Label>
                <Input
                  id="st-mail"
                  type="email"
                  required={quiz.require_student_email}
                  placeholder="nikos@school.gr"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                />
              </div>
            </div>

            {questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Ερώτηση {idx + 1} · {QUESTION_TYPE_LABELS[q.question_type as QuestionType] ?? q.question_type}
                  </span>
                  <span>
                    {q.points} {q.points === 1 ? "μονάδα" : "μονάδες"}
                  </span>
                </div>
                <p className="text-base font-semibold">{q.prompt}</p>
                {q.image_url && q.question_type !== "image_pins" ? (
                  <QuizQuestionImage imageUrl={q.image_url} />
                ) : null}

                {q.question_type === "multiple_choice" && Array.isArray(q.options) ? (
                  <div className="space-y-2">
                    {(q.options as unknown as string[]).map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                          answers[q.id] === opt
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-secondary/50"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={answers[q.id] === opt}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className="h-4 w-4 accent-primary"
                        />
                        <span className="text-sm">{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : null}

                {q.question_type === "true_false" ? (
                  <div className="flex gap-3">
                    {[
                      { label: "Σωστό", value: true },
                      { label: "Λάθος", value: false },
                    ].map((choice) => (
                      <Button
                        key={choice.label}
                        type="button"
                        variant={answers[q.id] === choice.value ? "default" : "outline"}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: choice.value }))}
                      >
                        {choice.label}
                      </Button>
                    ))}
                  </div>
                ) : null}

                {q.question_type === "matching" && Array.isArray(q.options) ? (
                  <div className="space-y-3">
                    {(q.options as unknown as MatchingPair[]).map((pair, pIdx) => {
                      const currentMap = (answers[q.id] as Record<string, string> | undefined) ?? {};
                      const allowMultiple = Boolean(q.allow_multiple_matches);
                      const availableChoices = getAvailableMatchingChoices(
                        matchingChoicesByQuestion[q.id] ?? [],
                        currentMap,
                        pair.left,
                        allowMultiple,
                      );
                      const selectedVal = currentMap[pair.left] ?? "";
                      return (
                        <div key={pIdx} className="grid sm:grid-cols-2 gap-2 items-center">
                          <div className="rounded-lg bg-secondary/60 px-3 py-2 text-sm font-medium">
                            {pair.left}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Select
                              value={selectedVal}
                              onValueChange={(val) =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: { ...currentMap, [pair.left]: val },
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Επίλεξε αντιστοιχία..." />
                              </SelectTrigger>
                              <SelectContent>
                                {availableChoices.map((opt) => (
                                  <SelectItem key={opt} value={opt}>
                                    {opt}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {selectedVal && !allowMultiple ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Καθαρισμός επιλογής για ${pair.left}`}
                                onClick={() => {
                                  const next = { ...currentMap };
                                  delete next[pair.left];
                                  setAnswers((prev) => ({ ...prev, [q.id]: next }));
                                }}
                              >
                                ×
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {q.question_type === "short_answer" ? (
                  <Input
                    placeholder="Γράψε την απάντησή σου..."
                    value={String(answers[q.id] ?? "")}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  />
                ) : null}

                {q.question_type === "image_matching" && Array.isArray(q.options) ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(q.options as unknown as ImageMatchingPair[]).map((pair) => {
                      const currentMap = (answers[q.id] as Record<string, string> | undefined) ?? {};
                      const allowMultiple = Boolean(q.allow_multiple_matches);
                      const availableChoices = getAvailableMatchingChoices(
                        matchingChoicesByQuestion[q.id] ?? [],
                        currentMap,
                        pair.id,
                        allowMultiple,
                      );
                      const selectedVal = currentMap[pair.id] ?? "";
                      return (
                        <div
                          key={pair.id}
                          className="rounded-xl border border-border bg-background p-3 space-y-3"
                        >
                          {pair.image_url ? (
                            <QuizQuestionImage
                              imageUrl={pair.image_url}
                              className="h-36 w-full rounded-lg object-contain bg-secondary/30"
                            />
                          ) : null}
                          <div className="flex items-center gap-1.5">
                            <Select
                              value={selectedVal}
                              onValueChange={(val) =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: { ...currentMap, [pair.id]: val },
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Επίλεξε αντιστοιχία..." />
                              </SelectTrigger>
                              <SelectContent>
                                {availableChoices.map((opt) => (
                                  <SelectItem key={opt} value={opt}>
                                    {opt}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {selectedVal && !allowMultiple ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Καθαρισμός επιλογής"
                                onClick={() => {
                                  const next = { ...currentMap };
                                  delete next[pair.id];
                                  setAnswers((prev) => ({ ...prev, [q.id]: next }));
                                }}
                              >
                                ×
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {q.question_type === "image_pins" && Array.isArray(q.options) ? (
                  <ImagePinsStudent
                    imageUrl={q.image_url}
                    pins={q.options as unknown as ImagePin[]}
                    allowMultipleMatches={Boolean(q.allow_multiple_matches)}
                    value={(answers[q.id] as Record<string, string> | undefined) ?? {}}
                    onChange={(nextMap) => setAnswers((prev) => ({ ...prev, [q.id]: nextMap }))}
                  />
                ) : null}
              </div>
            ))}

            <Button type="submit" size="lg" className="w-full" disabled={submitQuiz.isPending}>
              <Send className="mr-2 h-4 w-4" />
              {submitQuiz.isPending ? "Υποβολή απαντήσεων..." : "Υποβολή Quiz"}
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}