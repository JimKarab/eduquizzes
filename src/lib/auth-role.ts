import { supabase } from "@/integrations/supabase/client";

export type UserRole = "teacher" | "student";

const PENDING_ROLE_KEY = "eduquiz_pending_role";
const PENDING_JOIN_CODE_KEY = "eduquiz_pending_join_code";

export function setPendingRole(role: UserRole) {
  try {
    window.localStorage.setItem(PENDING_ROLE_KEY, role);
  } catch {
    // ignore storage errors
  }
}

export function consumePendingRole(): UserRole | null {
  try {
    const val = window.localStorage.getItem(PENDING_ROLE_KEY);
    window.localStorage.removeItem(PENDING_ROLE_KEY);
    return val === "student" || val === "teacher" ? val : null;
  } catch {
    return null;
  }
}

export function setPendingJoinCode(code: string) {
  try {
    window.localStorage.setItem(PENDING_JOIN_CODE_KEY, code.trim().toUpperCase());
  } catch {
    // ignore
  }
}

export function consumePendingJoinCode(): string | null {
  try {
    const val = window.localStorage.getItem(PENDING_JOIN_CODE_KEY);
    window.localStorage.removeItem(PENDING_JOIN_CODE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function ensureUserRole(fallbackRole?: UserRole, fullName?: string): Promise<UserRole> {
  const { data: existing } = await supabase
    .from("user_roles")
    .select("role")
    .maybeSingle();

  if (existing?.role === "teacher" || existing?.role === "student") {
    const { error } = await supabase.rpc("set_initial_role", {
      _role: existing.role,
      ...(fullName ? { _full_name: fullName } : {}),
    });
    if (error) throw error;
    consumePendingRole();
    return existing.role;
  }

  const pending = consumePendingRole();
  const chosen: UserRole = fallbackRole ?? pending ?? "teacher";

  const { data, error } = await supabase.rpc("set_initial_role", {
    _role: chosen,
    ...(fullName ? { _full_name: fullName } : {}),
  });

  if (!error && (data === "teacher" || data === "student")) {
    return data;
  }
  throw error ?? new Error("Αδυναμία ανάκτησης λογαριασμού.");
}