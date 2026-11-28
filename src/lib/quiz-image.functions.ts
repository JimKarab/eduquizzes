import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const imageUrlInput = z.object({
  imagePath: z.string().min(1).max(500),
});

export const getPublishedQuizImageUrlFn = createServerFn({ method: "POST" })
  .inputValidator(imageUrlInput)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: question, error } = await supabaseAdmin
      .from("quiz_questions")
      .select("id, quizzes!inner(is_published)")
      .eq("image_url", data.imagePath)
      .eq("quizzes.is_published", true)
      .limit(1)
      .maybeSingle();

    let allowed = Boolean(!error && question);

    if (!allowed) {
      const { data: imgMatchQuestions } = await supabaseAdmin
        .from("quiz_questions")
        .select("options, quizzes!inner(is_published)")
        .eq("question_type", "image_matching")
        .eq("quizzes.is_published", true);

      for (const row of imgMatchQuestions ?? []) {
        if (Array.isArray(row.options)) {
          const found = row.options.some(
            (item) =>
              item &&
              typeof item === "object" &&
              "image_url" in item &&
              (item as { image_url?: unknown }).image_url === data.imagePath,
          );
          if (found) {
            allowed = true;
            break;
          }
        }
      }
    }

    if (!allowed) {
      return { signedUrl: null };
    }

    const { data: signed } = await supabaseAdmin.storage
      .from("quiz-images")
      .createSignedUrl(data.imagePath, 900);

    return { signedUrl: signed?.signedUrl ?? null };
  });