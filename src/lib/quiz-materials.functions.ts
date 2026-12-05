import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { canViewPublishedQuizMaterial, parseQuizMaterials, QUIZ_MATERIALS_BUCKET } from "./quiz-materials";

export const getPublishedQuizMaterialUrlFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ shareCode: z.string().min(1).max(100), materialId: z.string().uuid() }))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: quiz, error } = await supabaseAdmin.from("quizzes")
      .select("teacher_id, is_published, materials_enabled, introductory_materials")
      .eq("share_code", data.shareCode).eq("is_published", true).eq("materials_enabled", true).maybeSingle();
    if (error || !canViewPublishedQuizMaterial(quiz, data.materialId)) return { signedUrl: null };
    const material = parseQuizMaterials(quiz?.introductory_materials).find((item) => item.id === data.materialId);
    if (!quiz || !material || !material.path.startsWith(`${quiz.teacher_id}/`)) return { signedUrl: null };
    const { data: signed, error: signingError } = await supabaseAdmin.storage
      .from(QUIZ_MATERIALS_BUCKET).createSignedUrl(material.path, 900);
    if (signingError) return { signedUrl: null };
    return { signedUrl: signed?.signedUrl ?? null };
  });