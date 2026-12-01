import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { gradeSubmission } from "@/lib/quiz-types";
import { resolveSubmissionIdentity } from "@/lib/submission-identity";

const submitQuizInput = z.object({
  quizId: z.string().uuid(),
  studentName: z.string().trim().min(1, "Συμπλήρωσε το ονοματεπώνυμό σου.").max(120),
  studentEmail: z.string().trim().max(255).optional().default(""),
  answers: z.record(z.string(), z.unknown()),
});

const emailSchema = z.string().email("Συμπλήρωσε ένα έγκυρο email.");

export const submitQuizAttemptFn = createServerFn({ method: "POST" })
  .inputValidator(submitQuizInput)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const identity = await resolveSubmissionIdentity(
      getRequest().headers.get("Authorization"),
      data.studentEmail,
      async (token) => {
        const { data: authData, error } = await supabaseAdmin.auth.getUser(token);
        return error ? null : authData.user;
      },
    );

    const { data: quiz, error: quizErr } = await supabaseAdmin
      .from("quizzes")
      .select("id, is_published, require_student_email")
      .eq("id", data.quizId)
      .eq("is_published", true)
      .maybeSingle();

    if (quizErr || !quiz) {
      throw new Error("Το quiz δεν είναι διαθέσιμο.");
    }

    const normalizedEmail = identity.email;
    if (quiz.require_student_email) {
      if (!normalizedEmail) {
        throw new Error("Το email είναι υποχρεωτικό για αυτό το quiz.");
      }
      const parsed = emailSchema.safeParse(normalizedEmail);
      if (!parsed.success) {
        throw new Error("Συμπλήρωσε ένα έγκυρο email.");
      }
    } else if (normalizedEmail) {
      const parsed = emailSchema.safeParse(normalizedEmail);
      if (!parsed.success) {
        throw new Error("Συμπλήρωσε ένα έγκυρο email.");
      }
    }

    if (normalizedEmail) {
      const { data: existingSubs, error: subCheckErr } = await supabaseAdmin
        .from("quiz_submissions")
        .select("id, retake_allowed")
        .eq("quiz_id", quiz.id)
        .ilike("student_email", normalizedEmail);

      if (subCheckErr) {
        throw new Error("Αποτυχία ελέγχου προηγούμενης υποβολής.");
      }

      if (existingSubs && existingSubs.length > 0) {
        const hasRetakeGrant = existingSubs.some((s) => s.retake_allowed);
        if (!hasRetakeGrant) {
          throw new Error(
            "Έχεις ήδη υποβάλει αυτό το quiz. Ζήτησε από τον καθηγητή σου να σου δώσει ξανά δικαίωμα.",
          );
        }
        const grantIds = existingSubs.filter((s) => s.retake_allowed).map((s) => s.id);
        if (grantIds.length > 0) {
          await supabaseAdmin
            .from("quiz_submissions")
            .update({ retake_allowed: false })
            .in("id", grantIds);
        }
      }
    }

    const { data: questions, error: qsErr } = await supabaseAdmin
      .from("quiz_questions")
      .select("id, question_type, correct_answer, points")
      .eq("quiz_id", quiz.id)
      .order("position");

    if (qsErr || !questions) {
      throw new Error("Αποτυχία φόρτωσης ερωτήσεων.");
    }

    const graded = gradeSubmission(questions, data.answers);

    const { error: insertErr } = await supabaseAdmin.from("quiz_submissions").insert({
      quiz_id: quiz.id,
      student_name: data.studentName.trim(),
      student_email: normalizedEmail || null,
      student_user_id: identity.userId,
      answers: data.answers as unknown as never,
      score: graded.score,
      max_score: graded.maxScore,
      percentage: graded.percentage,
      retake_allowed: false,
    });

    if (insertErr) {
      throw new Error("Αποτυχία αποθήκευσης απαντήσεων.");
    }

    return graded;
  });