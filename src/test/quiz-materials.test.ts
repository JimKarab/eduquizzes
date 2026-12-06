import { describe, expect, it } from "vitest";
import { canViewPublishedQuizMaterial, parseQuizMaterials, validateMaterialFile } from "@/lib/quiz-materials";

const material = { id: "11111111-1111-4111-8111-111111111111", path: "teacher/file.pdf", filename: "Βοήθημα.pdf", kind: "pdf" };
const quiz = { teacher_id: "teacher", is_published: true, materials_enabled: true, introductory_materials: [material] };

describe("introductory quiz materials", () => {
  it("accepts image, PDF and video uploads", () => {
    expect(validateMaterialFile({ type: "image/png", size: 100 })).toBe("image");
    expect(validateMaterialFile({ type: "application/pdf", size: 100 })).toBe("pdf");
    expect(validateMaterialFile({ type: "video/mp4", size: 100 })).toBe("video");
  });
  it("permits students to view enabled material in a published quiz", () => {
    expect(canViewPublishedQuizMaterial(quiz, material.id)).toBe(true);
  });
  it("hides material when the teacher disables it without deleting it", () => {
    expect(canViewPublishedQuizMaterial({ ...quiz, materials_enabled: false }, material.id)).toBe(false);
    expect(parseQuizMaterials(quiz.introductory_materials)).toEqual([material]);
  });
  it("denies material in unpublished quizzes", () => {
    expect(canViewPublishedQuizMaterial({ ...quiz, is_published: false }, material.id)).toBe(false);
  });
  it("denies material that is not attached to that quiz", () => {
    expect(canViewPublishedQuizMaterial(quiz, "22222222-2222-4222-8222-222222222222")).toBe(false);
    expect(canViewPublishedQuizMaterial(null, material.id)).toBe(false);
  });
  it("denies another teacher's file even if its metadata is attached to this quiz", () => {
    expect(canViewPublishedQuizMaterial({ ...quiz, teacher_id: "another-teacher" }, material.id)).toBe(false);
    expect(canViewPublishedQuizMaterial({ ...quiz, introductory_materials: [{ ...material, path: "teacher-other/file.pdf" }] }, material.id)).toBe(false);
  });
  it("rejects unsafe uploads and files above the storage limit", () => {
    expect(() => validateMaterialFile({ type: "text/html", size: 100 })).toThrow();
    expect(() => validateMaterialFile({ type: "video/mp4", size: 50 * 1024 * 1024 + 1 })).toThrow();
    expect(validateMaterialFile({ type: "video/mp4", size: 50 * 1024 * 1024 })).toBe("video");
    expect(() => validateMaterialFile({ type: "application/pdf", size: 0 })).toThrow();
  });
});