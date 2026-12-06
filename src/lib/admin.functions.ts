import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAdminOverviewFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || isAdmin !== true) throw new Error("Δεν έχεις δικαίωμα κεντρικής διαχείρισης.");
    const [teachers, classes] = await Promise.all([
      context.supabase.from("teachers").select("user_id, full_name, email").order("full_name"),
      context.supabase.from("classes").select("id, teacher_id, name, section, subject, join_code, class_students(count)").order("name"),
    ]);
    if (teachers.error || classes.error) throw new Error("Δεν ήταν δυνατή η φόρτωση των τάξεων.");
    return { teachers: teachers.data ?? [], classes: classes.data ?? [] };
  });

export const updateAdminClassFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ classId: z.string().uuid(), name: z.string().trim().min(1).max(200), section: z.string().trim().max(100), subject: z.string().trim().max(200) }))
  .handler(async ({ context, data }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || isAdmin !== true) throw new Error("Δεν έχεις δικαίωμα κεντρικής διαχείρισης.");
    const { data: updated, error } = await context.supabase.from("classes").update({ name: data.name, section: data.section || null, subject: data.subject || null, updated_at: new Date().toISOString() }).eq("id", data.classId).select("id").single();
    if (error || !updated) throw new Error("Δεν ήταν δυνατή η ενημέρωση της τάξης.");
    return { id: updated.id };
  });