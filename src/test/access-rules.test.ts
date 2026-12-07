import { describe, expect, it } from "vitest";
import { canManageAccount, canManageClass, getPortalPath, isRegistrationRole } from "@/lib/access-rules";

describe("central administrator and teacher class permissions", () => {
  it("routes administrators to their separate workspace", () => {
    expect(getPortalPath("admin")).toBe("/admin");
    expect(getPortalPath("teacher")).toBe("/dashboard");
    expect(getPortalPath("student")).toBe("/student");
  });
  it("does not allow public administrator registration", () => {
    expect(isRegistrationRole("admin")).toBe(false);
    expect(isRegistrationRole("teacher")).toBe(true);
    expect(isRegistrationRole("student")).toBe(true);
  });
  it("allows each teacher to manage only their own classes", () => {
    expect(canManageClass("teacher", "teacher-a", "teacher-a")).toBe(true);
    expect(canManageClass("teacher", "teacher-a", "teacher-b")).toBe(false);
  });
  it("allows central administrators to manage classes across teachers", () => {
    expect(canManageClass("admin", "admin-a", "teacher-b")).toBe(true);
  });
  it("never gives students class-management access", () => {
    expect(canManageClass("student", "student-a", "student-a")).toBe(false);
  });
  it("allows central administrators to manage teacher and student accounts, but not admin accounts", () => {
    expect(canManageAccount("admin", "admin-a", "teacher", "teacher-1")).toBe(true);
    expect(canManageAccount("admin", "admin-a", "student", "student-1")).toBe(true);
    expect(canManageAccount("admin", "admin-a", "admin", "admin-a")).toBe(false);
    expect(canManageAccount("admin", "admin-a", "admin", "admin-b")).toBe(false);
    expect(canManageAccount("teacher", "teacher-1", "student", "student-1")).toBe(false);
    expect(canManageAccount("student", "student-1", "teacher", "teacher-1")).toBe(false);
  });
});