import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" }) => PromiseLike<{ data: boolean | null; error: unknown }> }, userId: string) {
  const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (roleError || isAdmin !== true) throw new Error("Δεν έχεις δικαίωμα κεντρικής διαχείρισης.");
}

export const getAdminOverviewFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    await assertAdmin(context.supabase, context.userId);
    const [teachers, students, classes] = await Promise.all([
      context.supabase.from("teachers").select("user_id, full_name, email, created_at").order("full_name"),
      context.supabase.from("students").select("user_id, full_name, email, created_at").order("full_name"),
      context.supabase.from("classes").select("id, teacher_id, name, section, subject, join_code, class_students(count)").order("name"),
    ]);
    if (teachers.error || students.error || classes.error) {
      throw new Error("Δεν ήταν δυνατή η φόρτωση των δεδομένων διαχείρισης.");
    }
    return {
      teachers: teachers.data ?? [],
      students: students.data ?? [],
      classes: classes.data ?? [],
    };
  });

export const updateAdminClassFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ classId: z.string().uuid(), name: z.string().trim().min(1).max(200), section: z.string().trim().max(100), subject: z.string().trim().max(200) }))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: updated, error } = await context.supabase.from("classes").update({ name: data.name, section: data.section || null, subject: data.subject || null, updated_at: new Date().toISOString() }).eq("id", data.classId).select("id").single();
    if (error || !updated) throw new Error("Δεν ήταν δυνατή η ενημέρωση της τάξης.");
    return { id: updated.id };
  });

export const deleteAdminClassFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ classId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("class_students").delete().eq("class_id", data.classId);
    const { error } = await supabaseAdmin.from("classes").delete().eq("id", data.classId);
    if (error) throw new Error("Δεν ήταν δυνατή η διαγραφή της τάξης.");
    return { id: data.classId };
  });

export const updateAdminAccountFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      accountType: z.enum(["teacher", "student"]),
      fullName: z.string().trim().min(1, "Δώσε ονοματεπώνυμο.").max(120),
      email: z.string().trim().email("Δώσε έγκυρο email.").max(200),
    }),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) {
      throw new Error("Δεν μπορείς να τροποποιήσεις τον λογαριασμό διαχειριστή από εδώ.");
    }
    const { data: targetIsAdmin } = await context.supabase.rpc("has_role", { _user_id: data.userId, _role: "admin" });
    if (targetIsAdmin === true) {
      throw new Error("Δεν επιτρέπεται η τροποποίηση λογαριασμού διαχειριστή.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const normalizedEmail = data.email.toLowerCase();
    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      email: normalizedEmail,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (authError) throw new Error("Δεν ήταν δυνατή η ενημέρωση των στοιχείων σύνδεσης του λογαριασμού.");
    const now = new Date().toISOString();
    const table = data.accountType === "teacher" ? "teachers" : "students";
    const { error: profileError } = await supabaseAdmin
      .from(table)
      .update({ full_name: data.fullName, email: normalizedEmail, updated_at: now })
      .eq("user_id", data.userId);
    if (profileError) throw new Error("Δεν ήταν δυνατή η ενημέρωση της καρτέλας χρήστη.");
    await supabaseAdmin.from("user_roles").update({ full_name: data.fullName }).eq("user_id", data.userId);
    if (data.accountType === "student") {
      await supabaseAdmin
        .from("class_students")
        .update({ student_name: data.fullName, student_email: normalizedEmail })
        .eq("student_user_id", data.userId);
    }
    return { userId: data.userId };
  });

export const deleteAdminAccountFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), accountType: z.enum(["teacher", "student"]) }))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) {
      throw new Error("Δεν μπορείς να διαγράψεις τον δικό σου λογαριασμό.");
    }
    const { data: targetIsAdmin } = await context.supabase.rpc("has_role", { _user_id: data.userId, _role: "admin" });
    if (targetIsAdmin === true) {
      throw new Error("Δεν επιτρέπεται η διαγραφή λογαριασμού διαχειριστή.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.accountType === "teacher") {
      await supabaseAdmin.from("classes").delete().eq("teacher_id", data.userId);
      await supabaseAdmin.from("quizzes").delete().eq("teacher_id", data.userId);
      await supabaseAdmin.from("teachers").delete().eq("user_id", data.userId);
    } else {
      await supabaseAdmin.from("class_students").delete().eq("student_user_id", data.userId);
      await supabaseAdmin.from("quiz_submissions").delete().eq("student_user_id", data.userId);
      await supabaseAdmin.from("students").delete().eq("user_id", data.userId);
    }
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (deleteError) throw new Error("Δεν ήταν δυνατή η διαγραφή του λογαριασμού.");
    return { userId: data.userId };
  });