import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Plus, Trash2, Save, Loader2, ImagePlus, Paperclip, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { generateQuizFn } from "@/lib/ai/generate-quiz.functions";
import {
  AI_QUESTION_TYPES,
  DEFAULT_AI_QUESTION_TYPE_COUNTS,
  getAiQuestionTotal,
  type AiQuestionTypeCounts,
} from "@/lib/ai/question-type-counts";
import { QuizQuestionImage } from "@/components/QuizQuestionImage";
import { ImagePinsEditor } from "@/components/ImagePinsEditor";
import { QuizTagsEditor } from "@/components/QuizTagsEditor";
import { QuizMaterialsEditor } from "@/components/QuizMaterialsEditor";
import type { QuizMaterial } from "@/lib/quiz-materials";
import { normalizeQuizTags } from "@/lib/quiz-tags";
import { teacherQuizzes } from "@/lib/account-data";
import {
  QUESTION_TYPE_LABELS,
  generateShareCode,
  type QuestionType,
  type QuizQuestionDraft,
  type MatchingPair,
  type ImageMatchingPair,
  type ImagePin,
} from "@/lib/quiz-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

interface QuizEditorProps {
  teacherId: string;
  quizId?: string;
  initialTitle?: string;
  initialDescription?: string;
  initialClassId?: string | null;
  initialPublished?: boolean;
  initialRequireStudentEmail?: boolean;
  initialQuestions?: QuizQuestionDraft[];
  initialTags?: string[];
  initialMaterials?: QuizMaterial[];
  initialMaterialsEnabled?: boolean;
}

function createBlankQuestion(type: QuestionType, position: number): QuizQuestionDraft {
  if (type === "multiple_choice") {
    return {
      question_type: "multiple_choice",
      prompt: "",
      options: ["", "", "", ""],
      correct_answer: "",
      points: 1,
      position,
    };
  }
  if (type === "true_false") {
    return {
      question_type: "true_false",
      prompt: "",
      options: [],
      correct_answer: true,
      points: 1,
      position,
    };
  }
  if (type === "matching") {
    return {
      question_type: "matching",
      prompt: "Αντιστοίχισε τα παρακάτω στοιχεία:",
      allow_multiple_matches: false,
      options: [
        { left: "", right: "" },
        { left: "", right: "" },
        { left: "", right: "" },
      ],
      correct_answer: {},
      points: 2,
      position,
    };
  }
  if (type === "image_matching") {
    return {
      question_type: "image_matching",
      prompt: "Αντιστοίχισε κάθε εικόνα με τη σωστή ετικέτα:",
      allow_multiple_matches: false,
      options: [
        { id: `img_${Date.now()}_1`, image_url: "", label: "" },
        { id: `img_${Date.now()}_2`, image_url: "", label: "" },
      ],
      correct_answer: {},
      points: 2,
      position,
    };
  }
  if (type === "image_pins") {
    return {
      question_type: "image_pins",
      prompt: "Τοποθέτησε τη σωστή ετικέτα σε κάθε pin της εικόνας:",
      image_url: null,
      allow_multiple_matches: false,
      options: [],
      correct_answer: {},
      points: 2,
      position,
    };
  }
  return {
    question_type: "short_answer",
    prompt: "",
    options: [],
    correct_answer: "",
    points: 1,
    position,
  };
}

export function QuizEditor({
  teacherId,
  quizId,
  initialTitle = "",
  initialDescription = "",
  initialClassId = null,
  initialPublished = true,
  initialRequireStudentEmail = true,
  initialQuestions = [],
  initialTags = [],
  initialMaterials = [],
  initialMaterialsEnabled = false,
}: QuizEditorProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [tags, setTags] = useState(initialTags);
  const [materials, setMaterials] = useState(initialMaterials);
  const [materialsEnabled, setMaterialsEnabled] = useState(initialMaterialsEnabled);
  const [materialsUploading, setMaterialsUploading] = useState(false);
  const [classId, setClassId] = useState<string>(initialClassId ?? "none");
  const [isPublished, setIsPublished] = useState(initialPublished);
  const [requireStudentEmail, setRequireStudentEmail] = useState(initialRequireStudentEmail);
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>(
    initialQuestions.length > 0 ? initialQuestions : [createBlankQuestion("multiple_choice", 0)],
  );

  const [aiOpen, setAiOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiGrade, setAiGrade] = useState("");
  const [aiSourceText, setAiSourceText] = useState("");
  const [aiAttachment, setAiAttachment] = useState<{
    kind: "image" | "pdf";
    filename: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [uploadingPairKey, setUploadingPairKey] = useState<string | null>(null);
  const [aiTypeCounts, setAiTypeCounts] = useState<AiQuestionTypeCounts>({
    ...DEFAULT_AI_QUESTION_TYPE_COUNTS,
  });
  const aiCount = getAiQuestionTotal(aiTypeCounts);
  const [aiLoading, setAiLoading] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["teacher-classes-select", teacherId],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").eq("teacher_id", teacherId).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: tagSuggestions = [] } = useQuery({
    queryKey: ["teacher-quiz-tags", teacherId],
    queryFn: async () => {
      const { data, error } = await teacherQuizzes(teacherId);
      if (error) throw error;
      return normalizeQuizTags((data ?? []).flatMap((quiz) => quiz.tags)).sort((a, b) => a.localeCompare(b, "el"));
    },
  });

  async function handleQuestionImageUpload(idx: number, file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Επίλεξε αρχείο εικόνας (PNG, JPG, WEBP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Η εικόνα πρέπει να είναι έως 5MB.");
      return;
    }
    setUploadingIdx(idx);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${teacherId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("quiz-images").upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) throw error;
      updateQuestion(idx, { image_url: path });
      toast.success("Η εικόνα προστέθηκε στην ερώτηση!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Αποτυχία ανεβάσματος εικόνας.");
    } finally {
      setUploadingIdx(null);
    }
  }

  async function handleMatchingPairImageUpload(idx: number, pairId: string, file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Επίλεξε αρχείο εικόνας (PNG, JPG, WEBP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Η εικόνα πρέπει να είναι έως 5MB.");
      return;
    }
    const key = `${idx}-${pairId}`;
    setUploadingPairKey(key);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `${teacherId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("quiz-images").upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) throw error;
      setQuestions((prev) =>
        prev.map((q, i) => {
          if (i !== idx) return q;
          const pairs = (q.options as ImageMatchingPair[]).map((p) =>
            p.id === pairId ? { ...p, image_url: path } : p,
          );
          return { ...q, options: pairs };
        }),
      );
      toast.success("Η εικόνα προστέθηκε!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Αποτυχία ανεβάσματος εικόνας.");
    } finally {
      setUploadingPairKey(null);
    }
  }

  async function handleAiFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Το αρχείο πρέπει να είναι έως 8MB.");
      return;
    }
    if (
      file.type === "text/plain" ||
      file.type === "text/markdown" ||
      file.type === "text/csv" ||
      /\.(txt|md|csv)$/i.test(file.name)
    ) {
      const text = await file.text();
      setAiSourceText((prev) => (prev ? `${prev}\n\n${text}` : text));
      setAiAttachment(null);
      toast.success(`Φορτώθηκε το κείμενο από «${file.name}».`);
      return;
    }
    if (file.type === "application/pdf" || file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? "");
        const base64 = dataUrl.includes(",") ? (dataUrl.split(",")[1] ?? "") : "";
        if (!base64) {
          toast.error("Δεν ήταν δυνατή η ανάγνωση του αρχείου.");
          return;
        }
        setAiAttachment({
          kind: file.type === "application/pdf" ? "pdf" : "image",
          filename: file.name,
          mimeType: file.type,
          base64,
        });
      };
      reader.readAsDataURL(file);
      return;
    }
    toast.error("Υποστηρίζονται PDF, εικόνες (PNG/JPG/WEBP) και αρχεία κειμένου (TXT/MD/CSV).");
  }

  async function handleAiGenerate() {
    if (!aiTopic.trim() && !aiSourceText.trim() && !aiAttachment) {
      toast.error("Γράψε θέμα, επικόλλησε κείμενο ή επισύναψε έγγραφο/εικόνα.");
      return;
    }
    if (aiCount < 1) {
      toast.error("Βάλε τουλάχιστον μία ερώτηση σε έναν τύπο.");
      return;
    }
    if (aiCount > 30) {
      toast.error("Το σύνολο των ερωτήσεων μπορεί να είναι έως 30.");
      return;
    }
    setAiLoading(true);
    try {
      const generated = await generateQuizFn({
        data: {
          ...(aiTopic.trim() ? { topic: aiTopic.trim() } : {}),
          ...(aiGrade.trim() ? { gradeLevel: aiGrade.trim() } : {}),
          questionTypeCounts: aiTypeCounts,
          language: "Ελληνικά",
          ...(aiSourceText.trim() ? { sourceText: aiSourceText.trim() } : {}),
          ...(aiAttachment ? { attachment: aiAttachment } : {}),
        },
      });
      if (!title.trim()) setTitle(generated.title);
      if (!description.trim()) setDescription(generated.description);
      setQuestions(generated.questions);
      setAiOpen(false);
      toast.success(`Δημιουργήθηκαν ${generated.questions.length} ερωτήσεις με AI!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Αποτυχία παραγωγής quiz με AI.");
    } finally {
      setAiLoading(false);
    }
  }

  const saveQuiz = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Δώσε τίτλο στο quiz.");
      if (materialsUploading) throw new Error("Περίμενε να ολοκληρωθεί το ανέβασμα του υλικού.");
      const validQuestions = questions.filter((q) => q.prompt.trim().length > 0);
      if (validQuestions.length === 0) throw new Error("Πρόσθεσε τουλάχιστον μία ερώτηση.");

      let targetQuizId = quizId;
      const selectedClassId = classId === "none" ? null : classId;

      if (targetQuizId) {
        const { error } = await supabase
          .from("quizzes")
          .update({
            title: title.trim(),
            description: description.trim() || null,
            class_id: selectedClassId,
            is_published: isPublished,
            require_student_email: requireStudentEmail,
            updated_at: new Date().toISOString(),
            tags: normalizeQuizTags(tags),
            introductory_materials: materials,
            materials_enabled: materialsEnabled,
          })
          .eq("id", targetQuizId).eq("teacher_id", teacherId);
        if (error) throw error;

        const { error: delErr } = await supabase
          .from("quiz_questions")
          .delete()
          .eq("quiz_id", targetQuizId).eq("teacher_id", teacherId);
        if (delErr) throw delErr;
      } else {
        const { data, error } = await supabase
          .from("quizzes")
          .insert({
            teacher_id: teacherId,
            title: title.trim(),
            description: description.trim() || null,
            class_id: selectedClassId,
            share_code: generateShareCode(),
            is_published: isPublished,
            require_student_email: requireStudentEmail,
            tags: normalizeQuizTags(tags),
            introductory_materials: materials,
            materials_enabled: materialsEnabled,
          })
          .select("id")
          .single();
        if (error) throw error;
        targetQuizId = data.id;
      }

      if (!targetQuizId) throw new Error("Αποτυχία δημιουργίας quiz.");
      const savedQuizId = targetQuizId;
      const rows = validQuestions.map((q, idx) => {
        let correctAnswer = q.correct_answer;
        if (q.question_type === "matching") {
          const pairs = (q.options as MatchingPair[]).filter((p) => p.left.trim() && p.right.trim());
          const map: Record<string, string> = {};
          for (const p of pairs) map[p.left.trim()] = p.right.trim();
          correctAnswer = map;
        } else if (q.question_type === "image_matching") {
          const pairs = (q.options as ImageMatchingPair[]).filter(
            (p) => p.image_url && p.label.trim(),
          );
          const map: Record<string, string> = {};
          for (const p of pairs) map[p.id] = p.label.trim();
          correctAnswer = map;
        } else if (q.question_type === "image_pins") {
          const pins = (q.options as ImagePin[]).filter((p) => p.label.trim());
          const map: Record<string, string> = {};
          for (const p of pins) map[p.id] = p.label.trim();
          correctAnswer = map;
        }
        return {
          quiz_id: savedQuizId,
          teacher_id: teacherId,
          question_type: q.question_type,
          prompt: q.prompt.trim(),
          image_url: q.image_url ?? null,
          allow_multiple_matches: Boolean(q.allow_multiple_matches),
          options: q.options as unknown as never,
          correct_answer: correctAnswer as unknown as never,
          points: Math.max(1, q.points || 1),
          position: idx,
        };
      });

      const { error: qErr } = await supabase.from("quiz_questions").insert(rows);
      if (qErr) throw qErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["teacher-quiz-tags", teacherId] });
      queryClient.invalidateQueries({ queryKey: ["quiz-edit", quizId, teacherId] });
      toast.success(quizId ? "Το quiz ενημερώθηκε!" : "Το quiz αποθηκεύτηκε!");
      navigate({ to: "/dashboard" });
    },
    onError: (err: Error) => toast.error(err.message || "Αποτυχία αποθήκευσης."),
  });

  function updateQuestion(idx: number, patch: Partial<QuizQuestionDraft>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {quizId ? "Επεξεργασία Quiz" : "Νέο Quiz"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Φτιάξε ερωτήσεις χειροκίνητα ή χρησιμοποίησε το AI για αυτόματη παραγωγή.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setAiOpen(true)}>
            <Sparkles className="mr-2 h-4 w-4 text-primary" />
            Παραγωγή με AI
          </Button>
          <Button type="button" disabled={saveQuiz.isPending || materialsUploading} onClick={() => saveQuiz.mutate()}>
            <Save className="mr-2 h-4 w-4" />
            {saveQuiz.isPending ? "Αποθήκευση..." : "Αποθήκευση Quiz"}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quiz-title">Τίτλος Quiz *</Label>
            <Input
              id="quiz-title"
              placeholder="π.χ. Κεφάλαιο 3 — Εξισώσεις 1ου βαθμού"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quiz-class">Τάξη (προαιρετικό)</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger id="quiz-class">
                <SelectValue placeholder="Επίλεξε τάξη" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Χωρίς συγκεκριμένη τάξη</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <QuizTagsEditor tags={tags} suggestions={tagSuggestions} onChange={setTags} />

        <div className="space-y-1.5">
          <Label htmlFor="quiz-desc">Περιγραφή / Οδηγίες για μαθητές</Label>
          <Textarea
            id="quiz-desc"
            rows={2}
            placeholder="Σύντομες οδηγίες πριν ξεκινήσουν οι μαθητές..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-3 pt-1">
          <Switch id="quiz-pub" checked={isPublished} onCheckedChange={setIsPublished} />
          <Label htmlFor="quiz-pub" className="cursor-pointer">
            Δημοσιευμένο (οι μαθητές μπορούν να το ανοίξουν από το link)
          </Label>
        </div>

        <div className="flex items-center gap-3">
          <Switch
            id="quiz-req-email"
            checked={requireStudentEmail}
            onCheckedChange={setRequireStudentEmail}
          />
          <Label htmlFor="quiz-req-email" className="cursor-pointer">
            Υποχρεωτικό email & όνομα μαθητή (1 προσπάθεια ανά μαθητή, με δυνατότητα επανάληψης από εσένα)
          </Label>
        </div>
      </div>

      <QuizMaterialsEditor
        teacherId={teacherId}
        materials={materials}
        enabled={materialsEnabled}
        onChange={setMaterials}
        onEnabledChange={setMaterialsEnabled}
        onUploadingChange={setMaterialsUploading}
      />

      <div className="space-y-4">
        {questions.map((q, idx) => (
          <div key={idx} className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-primary">
                Ερώτηση {idx + 1} · {QUESTION_TYPE_LABELS[q.question_type]}
              </span>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Μονάδες:</Label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  className="w-16 h-8 text-center"
                  value={q.points}
                  onChange={(e) => updateQuestion(idx, { points: Math.max(1, Number(e.target.value) || 1) })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Διαγραφή ερώτησης"
                  onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Εκφώνηση</Label>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-primary cursor-pointer hover:underline">
                  {uploadingIdx === idx ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  <span>{q.image_url ? "Αλλαγή εικόνας" : "Προσθήκη εικόνας"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingIdx === idx}
                    onChange={(e) => handleQuestionImageUpload(idx, e.target.files?.[0])}
                  />
                </label>
              </div>
              <Input
                placeholder="Γράψε την ερώτηση..."
                value={q.prompt}
                onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
              />
              {q.image_url && q.question_type !== "image_pins" ? (
                <div className="relative inline-block pt-2">
                  <QuizQuestionImage imageUrl={q.image_url} className="max-h-44 rounded-lg border border-border object-contain" />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="h-6 w-6 absolute top-3 right-1 rounded-full"
                    aria-label="Αφαίρεση εικόνας"
                    onClick={() => updateQuestion(idx, { image_url: null })}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : null}
            </div>

            {q.question_type === "multiple_choice" ? (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">
                  Επιλογές (επίλεξε τη σωστή απάντηση αριστερά)
                </Label>
                {(q.options as string[]).map((opt, oIdx) => (
                  <div key={oIdx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${idx}`}
                      checked={q.correct_answer === opt && opt.trim().length > 0}
                      onChange={() => updateQuestion(idx, { correct_answer: opt })}
                      className="h-4 w-4 accent-primary"
                    />
                    <Input
                      placeholder={`Επιλογή ${oIdx + 1}`}
                      value={opt}
                      onChange={(e) => {
                        const next = [...(q.options as string[])];
                        const oldVal = next[oIdx];
                        next[oIdx] = e.target.value;
                        updateQuestion(idx, {
                          options: next,
                          ...(q.correct_answer === oldVal ? { correct_answer: e.target.value } : {}),
                        });
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {q.question_type === "true_false" ? (
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant={q.correct_answer === true ? "default" : "outline"}
                  size="sm"
                  onClick={() => updateQuestion(idx, { correct_answer: true })}
                >
                  Σωστό
                </Button>
                <Button
                  type="button"
                  variant={q.correct_answer === false ? "default" : "outline"}
                  size="sm"
                  onClick={() => updateQuestion(idx, { correct_answer: false })}
                >
                  Λάθος
                </Button>
              </div>
            ) : null}

            {q.question_type === "matching" ? (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Ζεύγη Αντιστοίχισης (Όρος → Αντιστοιχία)</Label>
                <div className="flex flex-wrap gap-2 pb-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={!q.allow_multiple_matches ? "default" : "outline"}
                    onClick={() => updateQuestion(idx, { allow_multiple_matches: false })}
                  >
                    Μία αντιστοιχία (μειώνονται οι επιλογές)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={q.allow_multiple_matches ? "default" : "outline"}
                    onClick={() => updateQuestion(idx, { allow_multiple_matches: true })}
                  >
                    Μία απάντηση σε πολλά
                  </Button>
                </div>
                {(q.options as MatchingPair[]).map((pair, pIdx) => (
                  <div key={pIdx} className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder={`Όρος ${pIdx + 1}`}
                      value={pair.left}
                      onChange={(e) => {
                        const next = [...(q.options as MatchingPair[])];
                        next[pIdx] = { left: e.target.value, right: pair.right };
                        updateQuestion(idx, { options: next });
                      }}
                    />
                    <Input
                      placeholder={`Αντιστοιχία ${pIdx + 1}`}
                      value={pair.right}
                      onChange={(e) => {
                        const next = [...(q.options as MatchingPair[])];
                        next[pIdx] = { left: pair.left, right: e.target.value };
                        updateQuestion(idx, { options: next });
                      }}
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateQuestion(idx, {
                      options: [...(q.options as MatchingPair[]), { left: "", right: "" }],
                    })
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Προσθήκη ζεύγους
                </Button>
              </div>
            ) : null}

            {q.question_type === "short_answer" ? (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Αναμενόμενη σωστή απάντηση</Label>
                <Input
                  placeholder="π.χ. Αθήνα"
                  value={String(q.correct_answer ?? "")}
                  onChange={(e) => updateQuestion(idx, { correct_answer: e.target.value })}
                />
              </div>
            ) : null}

            {q.question_type === "image_matching" ? (
              <div className="space-y-3">
                <Label className="text-xs text-muted-foreground">
                  Ζεύγη Εικόνας → Ετικέτας (ανέβασε εικόνα και γράψε τη σωστή αντιστοιχία)
                </Label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={!q.allow_multiple_matches ? "default" : "outline"}
                    onClick={() => updateQuestion(idx, { allow_multiple_matches: false })}
                  >
                    Μία αντιστοιχία (μειώνονται οι επιλογές)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={q.allow_multiple_matches ? "default" : "outline"}
                    onClick={() => updateQuestion(idx, { allow_multiple_matches: true })}
                  >
                    Μία απάντηση σε πολλά
                  </Button>
                </div>
                {(q.options as ImageMatchingPair[]).map((pair, pIdx) => {
                  const pairKey = `${idx}-${pair.id}`;
                  return (
                    <div
                      key={pair.id}
                      className="grid sm:grid-cols-[auto_1fr_auto] gap-3 items-center rounded-lg border border-border p-3"
                    >
                      <div className="flex items-center gap-2">
                        {pair.image_url ? (
                          <QuizQuestionImage
                            imageUrl={pair.image_url}
                            className="h-16 w-16 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
                            Εικόνα
                          </div>
                        )}
                        <label className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-secondary/60">
                          {uploadingPairKey === pairKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5 text-primary" />
                          )}
                          <span>{pair.image_url ? "Αλλαγή" : "Ανέβασμα"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingPairKey === pairKey}
                            onChange={(e) =>
                              handleMatchingPairImageUpload(idx, pair.id, e.target.files?.[0])
                            }
                          />
                        </label>
                      </div>
                      <Input
                        placeholder={`Ετικέτα για εικόνα ${pIdx + 1}`}
                        value={pair.label}
                        onChange={(e) => {
                          const next = (q.options as ImageMatchingPair[]).map((p) =>
                            p.id === pair.id ? { ...p, label: e.target.value } : p,
                          );
                          updateQuestion(idx, { options: next });
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Αφαίρεση ζεύγους"
                        onClick={() =>
                          updateQuestion(idx, {
                            options: (q.options as ImageMatchingPair[]).filter((p) => p.id !== pair.id),
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateQuestion(idx, {
                      options: [
                        ...(q.options as ImageMatchingPair[]),
                        { id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, image_url: "", label: "" },
                      ],
                    })
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Προσθήκη ζεύγους εικόνας
                </Button>
              </div>
            ) : null}

            {q.question_type === "image_pins" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={!q.allow_multiple_matches ? "default" : "outline"}
                    onClick={() => updateQuestion(idx, { allow_multiple_matches: false })}
                  >
                    Μία αντιστοιχία (μειώνονται οι επιλογές)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={q.allow_multiple_matches ? "default" : "outline"}
                    onClick={() => updateQuestion(idx, { allow_multiple_matches: true })}
                  >
                    Μία απάντηση σε πολλά
                  </Button>
                </div>
                <ImagePinsEditor
                  imageUrl={q.image_url}
                  pins={Array.isArray(q.options) ? (q.options as ImagePin[]) : []}
                  uploading={uploadingIdx === idx}
                  onUploadImage={(file) => handleQuestionImageUpload(idx, file)}
                  onChangePins={(nextPins) => updateQuestion(idx, { options: nextPins })}
                />
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            "multiple_choice",
            "true_false",
            "matching",
            "short_answer",
            "image_matching",
            "image_pins",
          ] as QuestionType[]
        ).map((type) => (
          <Button
            key={type}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setQuestions((prev) => [...prev, createBlankQuestion(type, prev.length)])}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {QUESTION_TYPE_LABELS[type]}
          </Button>
        ))}
      </div>

      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Παραγωγή Quiz με AI
            </DialogTitle>
            <DialogDescription>
              Δώσε θέμα ή επισύναψε κείμενο, PDF ή εικόνα και το Lovable AI θα παράγει ερωτήσεις και απαντήσεις.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ai-topic">Θέμα / Οδηγίες (προαιρετικό αν επισυνάψεις υλικό)</Label>
              <Input
                id="ai-topic"
                placeholder="π.χ. Ελληνική Επανάσταση 1821 ή Νόμοι του Νεύτωνα"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-grade">Τάξη / Επίπεδο</Label>
              <Input
                id="ai-grade"
                placeholder="π.χ. Β' Γυμνασίου"
                value={aiGrade}
                onChange={(e) => setAiGrade(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-source-text">Επικόλληση κειμένου / σημειώσεων (προαιρετικό)</Label>
              <Textarea
                id="ai-source-text"
                rows={3}
                placeholder="Επικόλλησε εδώ ένα απόσπασμα μαθήματος, άρθρο ή σημειώσεις..."
                value={aiSourceText}
                onChange={(e) => setAiSourceText(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-file">Επισύναψη εγγράφου ή εικόνας (PDF, TXT, PNG, JPG)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="ai-file"
                  type="file"
                  accept=".pdf,.txt,.md,.csv,image/*"
                  onChange={handleAiFileChange}
                />
              </div>
              {aiAttachment ? (
                <div className="flex items-center justify-between rounded-md border border-border bg-secondary/50 px-3 py-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Paperclip className="h-3.5 w-3.5 text-primary shrink-0" />
                    {aiAttachment.filename}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiAttachment(null)}
                    className="text-muted-foreground hover:text-foreground ml-2"
                    aria-label="Αφαίρεση αρχείου"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </div>
            <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Ερωτήσεις ανά τύπο</Label>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    aiCount > 30 || aiCount === 0
                      ? "bg-destructive/10 text-destructive"
                      : "bg-primary/10 text-primary"
                  }`}
                  aria-live="polite"
                >
                  Σύνολο: {aiCount} / 30
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Βάλε 0 για να εξαιρέσεις έναν τύπο. Το AI θα ακολουθήσει ακριβώς την κατανομή.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {AI_QUESTION_TYPES.map((type) => (
                  <div key={type} className="flex items-center justify-between gap-3">
                    <Label htmlFor={`ai-count-${type}`} className="text-sm font-normal">
                      {QUESTION_TYPE_LABELS[type]}
                    </Label>
                    <Input
                      id={`ai-count-${type}`}
                      type="number"
                      min={0}
                      max={30}
                      value={aiTypeCounts[type]}
                      onChange={(e) =>
                        setAiTypeCounts((prev) => ({
                          ...prev,
                          [type]: Math.min(30, Math.max(0, Math.round(Number(e.target.value) || 0))),
                        }))
                      }
                      className="h-9 w-20 text-center"
                    />
                  </div>
                ))}
              </div>
              {aiCount > 30 ? (
                <p className="text-xs text-destructive">Μείωσε τα ποσά ώστε το σύνολο να μην ξεπερνά τις 30 ερωτήσεις.</p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAiOpen(false)}>
              Ακύρωση
            </Button>
            <Button disabled={aiLoading || aiCount < 1 || aiCount > 30} onClick={handleAiGenerate}>
              {aiLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              {aiLoading ? "Δημιουργία..." : "Δημιουργία Quiz"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}