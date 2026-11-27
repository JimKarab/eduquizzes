import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const generateQuizSchema = z.object({
  topic: z.string().max(300).optional(),
  gradeLevel: z.string().max(100).optional(),
  count: z.number().int().min(1).max(30).default(5),
  questionTypes: z
    .array(z.enum(["multiple_choice", "true_false", "matching", "short_answer"]))
    .min(1),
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
      count: data.count,
      questionTypes: data.questionTypes,
      ...(data.language ? { language: data.language } : {}),
      ...(data.sourceText?.trim() ? { sourceText: data.sourceText.trim() } : {}),
      ...(data.attachment ? { attachment: data.attachment } : {}),
    });
  });