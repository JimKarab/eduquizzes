import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getAiQuestionTotal, normalizeAiQuestionTypeCounts } from "./question-type-counts";

const questionTypeCountsSchema = z
  .object({
    multiple_choice: z.number().int().min(0).max(30),
    true_false: z.number().int().min(0).max(30),
    matching: z.number().int().min(0).max(30),
    short_answer: z.number().int().min(0).max(30),
  })
  .refine(
    (counts) => {
      const total = getAiQuestionTotal(normalizeAiQuestionTypeCounts(counts));
      return total >= 1 && total <= 30;
    },
    { message: "Το σύνολο των ερωτήσεων πρέπει να είναι από 1 έως 30." },
  );

const generateQuizSchema = z.object({
  topic: z.string().max(300).optional(),
  gradeLevel: z.string().max(100).optional(),
  questionTypeCounts: questionTypeCountsSchema,
  language: z.string().max(40).optional(),
  sourceText: z.string().max(30000).optional(),
  attachment: z
    .object({
      kind: z.enum(["image", "pdf"]),
      filename: z.string().max(200),
      mimeType: z.string().max(100),
      base64: z.string().min(1),
    })
    .optional(),
});

export const generateQuizFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(generateQuizSchema)
  .handler(async ({ data }) => {
    if (!data.topic?.trim() && !data.sourceText?.trim() && !data.attachment) {
      throw new Error("Δώσε θέμα, κείμενο ή επισύναψε ένα αρχείο/εικόνα.");
    }
    const { generateQuizWithAi } = await import("./generate-quiz.server");
    return generateQuizWithAi({
      ...(data.topic?.trim() ? { topic: data.topic.trim() } : {}),
      ...(data.gradeLevel ? { gradeLevel: data.gradeLevel } : {}),
      questionTypeCounts: data.questionTypeCounts,
      ...(data.language ? { language: data.language } : {}),
      ...(data.sourceText?.trim() ? { sourceText: data.sourceText.trim() } : {}),
      ...(data.attachment ? { attachment: data.attachment } : {}),
    });
  });