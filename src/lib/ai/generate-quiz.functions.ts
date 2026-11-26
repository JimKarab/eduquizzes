import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const generateQuizSchema = z.object({
  topic: z.string().min(2, "Δώσε ένα θέμα για το quiz").max(300),
  gradeLevel: z.string().max(100).optional(),
  count: z.number().int().min(1).max(15).default(5),
  questionTypes: z
    .array(z.enum(["multiple_choice", "true_false", "matching", "short_answer"]))
    .min(1),
  language: z.string().max(40).optional(),
});

export const generateQuizFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(generateQuizSchema)
  .handler(async ({ data }) => {
    const { generateQuizWithAi } = await import("./generate-quiz.server");
    return generateQuizWithAi({
      topic: data.topic,
      ...(data.gradeLevel ? { gradeLevel: data.gradeLevel } : {}),
      count: data.count,
      questionTypes: data.questionTypes,
      ...(data.language ? { language: data.language } : {}),
    });
  });