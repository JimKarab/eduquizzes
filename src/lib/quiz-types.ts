export type QuestionType =
  | "multiple_choice"
  | "true_false"
  | "matching"
  | "short_answer"
  | "image_matching"
  | "image_pins";

export interface MatchingPair {
  left: string;
  right: string;
}

export interface ImageMatchingPair {
  id: string;
  image_url: string;
  label: string;
}

export interface ImagePin {
  id: string;
  x: number;
  y: number;
  label: string;
}

export interface QuizQuestionDraft {
  id?: string;
  question_type: QuestionType;
  prompt: string;
  image_url?: string | null;
  allow_multiple_matches?: boolean;
  options: string[] | MatchingPair[] | ImageMatchingPair[] | ImagePin[];
  correct_answer: string | boolean | Record<string, string>;
  points: number;
  position: number;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: "Πολλαπλής επιλογής",
  true_false: "Σωστό / Λάθος",
  matching: "Αντιστοίχιση",
  short_answer: "Σύντομη απάντηση",
  image_matching: "Αντιστοίχιση με εικόνα",
  image_pins: "Ετικέτες σε εικόνα (Pins)",
};

export function generateShareCode(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)] ?? "a";
  }
  return out;
}

export function getAvailableMatchingChoices(
  allChoices: string[],
  currentAnswers: Record<string, string>,
  currentKey: string,
  allowMultiple: boolean,
): string[] {
  const uniqueChoices = Array.from(new Set(allChoices.filter(Boolean)));
  if (allowMultiple) return uniqueChoices;

  const usedByOthers = new Set(
    Object.entries(currentAnswers)
      .filter(([key, val]) => key !== currentKey && Boolean(val))
      .map(([, val]) => val),
  );

  return uniqueChoices.filter((choice) => !usedByOthers.has(choice));
}

export function gradeSubmission(
  questions: Array<{
    id: string;
    question_type: string;
    correct_answer: unknown;
    points: number;
  }>,
  answers: Record<string, unknown>,
): { score: number; maxScore: number; percentage: number; results: Record<string, boolean> } {
  let score = 0;
  let maxScore = 0;
  const results: Record<string, boolean> = {};

  for (const q of questions) {
    const pts = Math.max(1, q.points || 1);
    maxScore += pts;
    const given = answers[q.id];
    let isCorrect = false;

    if (q.question_type === "multiple_choice") {
      isCorrect = typeof given === "string" && given.trim() === String(q.correct_answer ?? "").trim();
    } else if (q.question_type === "true_false") {
      const expected = q.correct_answer === true || q.correct_answer === "true";
      const actual = given === true || given === "true";
      isCorrect = typeof given !== "undefined" && given !== "" && actual === expected;
    } else if (q.question_type === "short_answer") {
      const expected = String(q.correct_answer ?? "").trim().toLowerCase();
      const actual = String(given ?? "").trim().toLowerCase();
      isCorrect = expected.length > 0 && actual === expected;
    } else if (
      q.question_type === "matching" ||
      q.question_type === "image_matching" ||
      q.question_type === "image_pins"
    ) {
      const expectedMap =
        q.correct_answer && typeof q.correct_answer === "object"
          ? (q.correct_answer as Record<string, string>)
          : {};
      const givenMap =
        given && typeof given === "object" ? (given as Record<string, string>) : {};
      const keys = Object.keys(expectedMap);
      isCorrect =
        keys.length > 0 &&
        keys.every((k) => (givenMap[k] ?? "").trim() === (expectedMap[k] ?? "").trim());
    }

    results[q.id] = isCorrect;
    if (isCorrect) score += pts;
  }

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  return { score, maxScore, percentage, results };
}

export interface ParsedClassroomStudent {
  student_name: string;
  student_email: string | null;
}

export function parseClassroomCsv(raw: string): ParsedClassroomStudent[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const students: ParsedClassroomStudent[] = [];

  for (const line of lines) {
    const parts = line.split(/[,;\t]/).map((p) => p.replace(/^"|"$/g, "").trim());
    const first = parts[0] ?? "";
    if (!first) continue;
    const lower = first.toLowerCase();
    if (
      lower === "name" ||
      lower === "first name" ||
      lower === "last name" ||
      lower === "όνομα" ||
      lower === "ονοματεπώνυμο" ||
      lower === "email"
    ) {
      continue;
    }

    const emailPart = parts.find((p) => p.includes("@")) ?? null;
    const nameParts = parts.filter((p) => p && !p.includes("@"));
    const fullName = nameParts.join(" ").trim() || (emailPart ? emailPart.split("@")[0] ?? emailPart : "");
    if (fullName) {
      students.push({ student_name: fullName, student_email: emailPart });
    }
  }
  return students;
}

export function exportSubmissionsToClassroomCsv(
  quizTitle: string,
  submissions: Array<{
    student_name: string;
    student_email: string | null;
    score: number;
    max_score: number;
    percentage: number;
    submitted_at: string;
  }>,
): string {
  const header = ["Ονοματεπώνυμο", "Email", "Quiz", "Βαθμολογία", "Μέγιστο", "Ποσοστό (%)", "Ημερομηνία"];
  const rows = submissions.map((s) => [
    `"${s.student_name.replace(/"/g, '""')}"`,
    `"${(s.student_email ?? "").replace(/"/g, '""')}"`,
    `"${quizTitle.replace(/"/g, '""')}"`,
    String(s.score),
    String(s.max_score),
    String(s.percentage),
    `"${new Date(s.submitted_at).toLocaleString("el-GR")}"`,
  ]);
  return "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
}