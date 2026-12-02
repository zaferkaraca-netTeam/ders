import { describe, expect, it } from "vitest";
import {
  canManageAllUsers,
  canManageClass,
  canManageCurriculum,
  canViewStudent,
  isAdmin,
  isStaff,
  roleHome,
} from "@/lib/permissions";
import { onboardingSchema, registerSchema } from "@/lib/validation/auth";

describe("rol ve yetki matrisi", () => {
  it("admin her şeyi yönetir", () => {
    expect(isAdmin("ADMIN")).toBe(true);
    expect(isStaff("ADMIN")).toBe(true);
    expect(canManageAllUsers("ADMIN")).toBe(true);
    expect(canManageCurriculum("ADMIN")).toBe(true);
    expect(canManageClass("ADMIN", "teacher-1", "admin-1")).toBe(true);
  });

  it("öğretmen yalnızca kendi sınıfını ve dersini yönetir", () => {
    expect(canManageCurriculum("TEACHER", ["subject-1"], "subject-1")).toBe(true);
    expect(canManageCurriculum("TEACHER", ["subject-2"], "subject-1")).toBe(false);
    expect(canManageAllUsers("TEACHER")).toBe(false);
    expect(canManageClass("TEACHER", "teacher-1", "teacher-1")).toBe(true);
    expect(canManageClass("TEACHER", "teacher-2", "teacher-1")).toBe(false);
  });

  it("öğrenci yönetim yetkisine sahip değildir", () => {
    expect(isStaff("STUDENT")).toBe(false);
    expect(canManageCurriculum("STUDENT")).toBe(false);
    expect(canManageClass("STUDENT", "teacher-1", "student-1")).toBe(false);
    expect(roleHome("STUDENT")).toBe("/ana-sayfa");
  });

  it("öğretmen yalnızca kendi öğrencisini görebilir", () => {
    expect(canViewStudent("ADMIN", "admin-1", { teacherIds: ["teacher-2"] })).toBe(true);
    expect(canViewStudent("TEACHER", "teacher-1", { teacherIds: ["teacher-1"] })).toBe(true);
    expect(canViewStudent("TEACHER", "teacher-1", { teacherIds: ["teacher-2"] })).toBe(false);
    expect(canViewStudent("STUDENT", "student-1", { teacherIds: [] })).toBe(false);
  });
});

describe("auth form şemaları", () => {
  it("geçerli kayıt formunu kabul eder", () => {
    const result = registerSchema.safeParse({
      name: "Ayşe",
      email: "Ayse@Example.com",
      password: "12345678",
      guardianName: "Mehmet Yılmaz",
      guardianRelation: "FATHER",
      guardianEmail: "veli@example.com",
      guardianPhone: "05550000000",
      classCode: "5A-2K9F",
      kvkk: "on",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("ayse@example.com");
  });

  it("KVKK onayı olmadan kayıt kabul etmez", () => {
    const result = registerSchema.safeParse({
      name: "Ayşe",
      email: "ayse@example.com",
      password: "12345678",
      kvkk: "off",
    });
    expect(result.success).toBe(false);
  });

  it("onboarding seviye ve en az bir ders ister", () => {
    const result = onboardingSchema.safeParse({
      levelId: "",
      subjectIds: [],
      agentName: "Mavi",
      agentAvatar: "🐬",
    });
    expect(result.success).toBe(false);
  });
});
