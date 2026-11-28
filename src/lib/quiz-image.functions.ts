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

    if (error || !question) {
      return { signedUrl: null };
    }

    const { data: signed } = await supabaseAdmin.storage
      .from("quiz-images")
      .createSignedUrl(data.imagePath, 900);

    return { signedUrl: signed?.signedUrl ?? null };
  });