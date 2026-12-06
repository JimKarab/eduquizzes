import { z } from "zod";

export const QUIZ_MATERIALS_BUCKET = "quiz-materials";
export const MAX_MATERIAL_BYTES = 50 * 1024 * 1024;
export const MATERIAL_MIME_TYPES = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  "application/pdf": "pdf",
  "video/mp4": "video",
  "video/webm": "video",
  "video/ogg": "video",
} as const;

export const quizMaterialSchema = z.object({
  id: z.string().uuid(),
  path: z.string().min(1).max(500),
  filename: z.string().min(1).max(200),
  kind: z.enum(["image", "pdf", "video"]),
});
export type QuizMaterial = z.infer<typeof quizMaterialSchema>;

export function parseQuizMaterials(value: unknown): QuizMaterial[] {
  const result = z.array(quizMaterialSchema).safeParse(value);
  return result.success ? result.data : [];
}

export function validateMaterialFile(file: { type: string; size: number }): QuizMaterial["kind"] {
  const kind = MATERIAL_MIME_TYPES[file.type as keyof typeof MATERIAL_MIME_TYPES];
  if (!kind) throw new Error("Επίλεξε εικόνα (JPG, PNG, WEBP, GIF), PDF ή βίντεο (MP4, WEBM, OGG).");
  if (file.size > MAX_MATERIAL_BYTES) throw new Error("Κάθε αρχείο πρέπει να είναι έως 50MB.");
  if (file.size === 0) throw new Error("Το αρχείο είναι κενό.");
  return kind;
}

export function canViewPublishedQuizMaterial(
  quiz: { teacher_id: string; is_published: boolean; materials_enabled: boolean; introductory_materials: unknown } | null,
  materialId: string,
): boolean {
  return Boolean(quiz?.is_published && quiz.materials_enabled &&
    parseQuizMaterials(quiz.introductory_materials).some((material) =>
      material.id === materialId && material.path.startsWith(`${quiz.teacher_id}/`)));
}