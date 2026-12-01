export async function resolveSubmissionIdentity(
  authorization: string | null,
  guestEmail: string,
  validate: (token: string) => Promise<{ id: string; email?: string } | null>,
) {
  if (!authorization) return { userId: null, email: guestEmail.trim().toLowerCase() };
  const match = /^Bearer\s+(\S+)$/i.exec(authorization);
  const token = match?.[1];
  if (!token) throw new Error("Η σύνδεση δεν είναι έγκυρη.");
  const user = await validate(token);
  if (!user) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
  return { userId: user.id, email: (user.email ?? "").trim().toLowerCase() };
}