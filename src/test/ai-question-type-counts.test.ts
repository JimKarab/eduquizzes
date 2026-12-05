import { describe, expect, it } from "vitest";
import {
  getActiveAiQuestionTypes,
  getAiQuestionTotal,
  hasExactQuestionTypeCounts,
  normalizeAiQuestionTypeCounts,
  selectQuestionsWithinTypeCounts,
} from "@/lib/ai/question-type-counts";

describe("AI question type counts", () => {
  it("uses the requested number for each type and calculates their total", () => {
    const counts = normalizeAiQuestionTypeCounts({
      multiple_choice: 3,
      true_false: 2,
      matching: 1,
      short_answer: 4,
    });

    expect(getAiQuestionTotal(counts)).toBe(10);
    expect(getActiveAiQuestionTypes(counts)).toEqual([
      "multiple_choice",
      "true_false",
      "matching",
      "short_answer",
    ]);
  });

  it("excludes types whose requested count is zero", () => {
    const counts = normalizeAiQuestionTypeCounts({
      multiple_choice: 3,
      true_false: 0,
      matching: 2,
      short_answer: 0,
    });

    expect(getAiQuestionTotal(counts)).toBe(5);
    expect(getActiveAiQuestionTypes(counts)).toEqual(["multiple_choice", "matching"]);
  });

  it("keeps only the requested quantity of each generated type", () => {
    const questions = [
      { question_type: "multiple_choice", prompt: "MC 1" },
      { question_type: "multiple_choice", prompt: "MC extra" },
      { question_type: "true_false", prompt: "TF 1" },
      { question_type: "multiple_choice", prompt: "MC 2" },
    ];
    const counts = normalizeAiQuestionTypeCounts({
      multiple_choice: 2,
      true_false: 1,
      matching: 0,
      short_answer: 0,
    });

    const selected = selectQuestionsWithinTypeCounts(questions, counts);

    expect(selected.map((question) => question.prompt)).toEqual(["MC 1", "MC extra", "TF 1"]);
    expect(hasExactQuestionTypeCounts(selected, counts)).toBe(true);
  });

  it("rejects a generated set that does not satisfy every requested type count", () => {
    const counts = normalizeAiQuestionTypeCounts({
      multiple_choice: 2,
      true_false: 1,
      matching: 0,
      short_answer: 0,
    });

    expect(
      hasExactQuestionTypeCounts(
        [{ question_type: "multiple_choice" }, { question_type: "true_false" }],
        counts,
      ),
    ).toBe(false);
  });
});
