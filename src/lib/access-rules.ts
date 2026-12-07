export type UserRole = "teacher" | "student" | "admin";
export type RegistrationRole = Exclude<UserRole, "admin">;

export function isRegistrationRole(role: unknown): role is RegistrationRole {
  return role === "teacher" || role === "student";
}

export function getPortalPath(role: UserRole): "/admin" | "/student" | "/dashboard" {
  return role === "admin" ? "/admin" : role === "student" ? "/student" : "/dashboard";
}

export function canManageClass(role: UserRole, userId: string, teacherId: string): boolean {
  return role === "admin" || (role === "teacher" && userId === teacherId);
}

export function canManageAccount(
  actorRole: UserRole,
  actorUserId: string,
  targetRole: UserRole,
  targetUserId: string,
): boolean {
  return actorRole === "admin" && targetRole !== "admin" && actorUserId !== targetUserId;
}