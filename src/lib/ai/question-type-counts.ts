import { QUESTION_TYPE_LABELS } from "@/lib/quiz-types";

export const AI_QUESTION_TYPES = [
  "multiple_choice",
  "true_false",
  "matching",
  "short_answer",
] as const;

export type AiQuestionType = (typeof AI_QUESTION_TYPES)[number];
export type AiQuestionTypeCounts = Record<AiQuestionType, number>;

export const DEFAULT_AI_QUESTION_TYPE_COUNTS: AiQuestionTypeCounts = {
  multiple_choice: 2,
  true_false: 1,
  matching: 1,
  short_answer: 1,
};

export function normalizeAiQuestionTypeCounts(
  counts: Partial<Record<AiQuestionType, number>>,
): AiQuestionTypeCounts {
  return Object.fromEntries(
    AI_QUESTION_TYPES.map((type) => {
      const value = counts[type] ?? 0;
      const normalized = Number.isFinite(value) ? Math.round(value) : 0;
      return [type, Math.min(30, Math.max(0, normalized))];
    }),
  ) as AiQuestionTypeCounts;
}

export function getAiQuestionTotal(counts: AiQuestionTypeCounts): number {
  return AI_QUESTION_TYPES.reduce((total, type) => total + counts[type], 0);
}

export function getActiveAiQuestionTypes(counts: AiQuestionTypeCounts): AiQuestionType[] {
  return AI_QUESTION_TYPES.filter((type) => counts[type] > 0);
}

export function formatAiQuestionTypePlan(counts: AiQuestionTypeCounts): string {
  return getActiveAiQuestionTypes(counts)
    .map((type) => `- ${QUESTION_TYPE_LABELS[type]} (${type}): ΑΚΡΙΒΩΣ ${counts[type]} ερωτήσεις`)
    .join("\n");
}

export function selectQuestionsWithinTypeCounts<T extends { question_type: string }>(
  questions: T[],
  counts: AiQuestionTypeCounts,
): T[] {
  const remaining = { ...counts };

  return questions.filter((question) => {
    if (!AI_QUESTION_TYPES.includes(question.question_type as AiQuestionType)) return false;
    const type = question.question_type as AiQuestionType;
    if (remaining[type] <= 0) return false;
    remaining[type] -= 1;
    return true;
  });
}

export function hasExactQuestionTypeCounts(
  questions: Array<{ question_type: string }>,
  counts: AiQuestionTypeCounts,
): boolean {
  const actual: AiQuestionTypeCounts = {
    multiple_choice: 0,
    true_false: 0,
    matching: 0,
    short_answer: 0,
  };

  for (const question of questions) {
    if (!AI_QUESTION_TYPES.includes(question.question_type as AiQuestionType)) return false;
    actual[question.question_type as AiQuestionType] += 1;
  }

  return AI_QUESTION_TYPES.every((type) => actual[type] === counts[type]);
}
