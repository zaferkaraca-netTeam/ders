import type { UserRole } from "@prisma/client";

export const STAFF_ROLES = ["ADMIN", "TEACHER"] as const satisfies readonly UserRole[];

export function isAdmin(role: UserRole | null | undefined): boolean {
  return role === "ADMIN";
}

export function isStaff(role: UserRole | null | undefined): boolean {
  return role === "ADMIN" || role === "TEACHER";
}

export function canManageCurriculum(
  role: UserRole | null | undefined,
  teacherSubjectIds: string[] = [],
  subjectId?: string,
): boolean {
  if (isAdmin(role)) return true;
  if (role !== "TEACHER" || !subjectId) return false;
  return teacherSubjectIds.includes(subjectId);
}

export function canManageAllUsers(role: UserRole | null | undefined): boolean {
  return isAdmin(role);
}

export function canManageClass(
  role: UserRole | null | undefined,
  teacherId: string,
  actorId: string,
): boolean {
  return isAdmin(role) || (role === "TEACHER" && teacherId === actorId);
}

export function canViewStudent(
  role: UserRole | null | undefined,
  actorId: string,
  student: { teacherIds: string[] },
): boolean {
  return isAdmin(role) || (role === "TEACHER" && student.teacherIds.includes(actorId));
}

export function roleHome(role: UserRole | null | undefined): string {
  if (role === "ADMIN") return "/admin";
  if (role === "TEACHER") return "/ogretmen";
  return "/ana-sayfa";
}
