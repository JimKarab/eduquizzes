import { supabase } from "@/integrations/supabase/client";

export function teacherQuizzes(userId: string) {
  return supabase.from("quizzes").select("*, classes(name)").eq("teacher_id", userId).order("created_at", { ascending: false });
}

export function teacherClasses(userId: string) {
  return supabase.from("classes").select("*, class_students(*)").eq("teacher_id", userId).order("created_at", { ascending: false });
}

export function teacherSubmissions(userId: string) {
  return supabase.from("quiz_submissions")
    .select("id, quiz_id, percentage, quizzes!inner(teacher_id)")
    .eq("quizzes.teacher_id", userId);
}

export function studentSubmissions(userId: string) {
  return supabase.from("quiz_submissions")
    .select("*, quizzes(id, title, share_code, class_id, classes(id, name))")
    .eq("student_user_id", userId).order("submitted_at", { ascending: false });
}