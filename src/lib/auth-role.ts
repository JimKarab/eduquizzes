import { supabase } from "@/integrations/supabase/client";
import { isRegistrationRole, type RegistrationRole, type UserRole } from "@/lib/access-rules";
export { getPortalPath, isRegistrationRole, type RegistrationRole, type UserRole } from "@/lib/access-rules";

const PENDING_ROLE_KEY = "eduquiz_pending_role";
const PENDING_JOIN_CODE_KEY = "eduquiz_pending_join_code";

export function setPendingRole(role: RegistrationRole) {
  try {
    window.localStorage.setItem(PENDING_ROLE_KEY, role);
  } catch {
    // ignore storage errors
  }
}

export function consumePendingRole(): RegistrationRole | null {
  try {
    const val = window.localStorage.getItem(PENDING_ROLE_KEY);
    window.localStorage.removeItem(PENDING_ROLE_KEY);
    return isRegistrationRole(val) ? val : null;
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

export async function ensureUserRole(fallbackRole?: RegistrationRole, fullName?: string): Promise<UserRole> {
  const { data: existing } = await supabase
    .from("user_roles")
    .select("role")
    .maybeSingle();

  if (existing?.role === "admin") {
    consumePendingRole();
    return "admin";
  }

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
  const chosen: RegistrationRole = fallbackRole ?? pending ?? "teacher";

  const { data, error } = await supabase.rpc("set_initial_role", {
    _role: chosen,
    ...(fullName ? { _full_name: fullName } : {}),
  });

  if (!error && (data === "teacher" || data === "student" || data === "admin")) {
    return data;
  }
  throw error ?? new Error("Αδυναμία ανάκτησης λογαριασμού.");
}