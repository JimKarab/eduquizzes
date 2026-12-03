import { describe, expect, it } from "vitest";
import { matchesQuizTag, normalizeQuizTags } from "@/lib/quiz-tags";

describe("quiz labels", () => {
  it("keeps multiple class and subject labels on a quiz", () => {
    expect(normalizeQuizTags(["Α΄ Γυμνασίου", "Μαθηματικά"])).toEqual(["Α΄ Γυμνασίου", "Μαθηματικά"]);
  });
  it("removes blanks and duplicate labels", () => {
    expect(normalizeQuizTags([" Α΄  Γυμνασίου ", "α΄ γυμνασίου", " "])).toEqual(["Α΄ Γυμνασίου"]);
  });
  it("filters quizzes by the selected class label", () => {
    expect(matchesQuizTag(["Α΄ Γυμνασίου", "Μαθηματικά"], "α΄ γυμνασίου")).toBe(true);
    expect(matchesQuizTag(["Β΄ Γυμνασίου"], "Α΄ Γυμνασίου")).toBe(false);
    expect(matchesQuizTag([], "Α΄ Γυμνασίου")).toBe(false);
  });
});