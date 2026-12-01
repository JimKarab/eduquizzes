import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSubmissionIdentity } from "@/lib/submission-identity";

const queries = vi.hoisted(() => ({
  from: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: queries }));
import { teacherQuizzes, teacherClasses, teacherSubmissions, studentSubmissions } from "@/lib/account-data";

beforeEach(() => {
  vi.clearAllMocks();
  for (const method of Object.values(queries)) method.mockReturnValue(queries);
});

describe("account isolation", () => {
  it("loads only each teacher's quizzes even when others are published", () => {
    teacherQuizzes("teacher-a");
    expect(queries.eq).toHaveBeenCalledWith("teacher_id", "teacher-a");
    queries.eq.mockClear();
    teacherQuizzes("teacher-b");
    expect(queries.eq).toHaveBeenCalledWith("teacher_id", "teacher-b");
    expect(queries.eq).not.toHaveBeenCalledWith("teacher_id", "teacher-a");
  });
  it("loads only the teacher's own classes", () => {
    teacherClasses("teacher-b");
    expect(queries.eq).toHaveBeenCalledWith("teacher_id", "teacher-b");
  });
  it("scopes teacher reports through an inner ownership join", () => {
    teacherSubmissions("teacher-a");
    expect(queries.select).toHaveBeenCalledWith("id, quiz_id, percentage, quizzes!inner(teacher_id)");
    expect(queries.eq).toHaveBeenCalledWith("quizzes.teacher_id", "teacher-a");
  });
  it("scopes personal reports by verified student ID, not an email typed by another person", () => {
    studentSubmissions("student-a");
    expect(queries.eq).toHaveBeenCalledWith("student_user_id", "student-a");
  });
  it("derives submission ownership and email only from a verified token", async () => {
    const validate = vi.fn().mockResolvedValue({ id: "student-a", email: "a@example.org" });
    const identity = await resolveSubmissionIdentity("Bearer valid", "b@example.org", validate);
    expect(identity).toEqual({ userId: "student-a", email: "a@example.org" });
    expect(validate).toHaveBeenCalledWith("valid");
  });
  it("rejects an invalid session instead of saving it as a guest", async () => {
    await expect(resolveSubmissionIdentity("Bearer invalid", "b@example.org", async () => null)).rejects.toThrow();
  });
  it("keeps intentional guest attempts unowned", async () => {
    const validate = vi.fn();
    expect(await resolveSubmissionIdentity(null, " GUEST@example.org ", validate)).toEqual({ userId: null, email: "guest@example.org" });
    expect(validate).not.toHaveBeenCalled();
  });
});