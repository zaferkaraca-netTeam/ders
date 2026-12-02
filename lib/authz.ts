import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { roleHome } from "@/lib/permissions";

export async function requireRole(...roles: UserRole[]) {
  const session = await auth();
  if (!session?.user?.id) redirect("/giris");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true, isActive: true, teacherApprovedAt: true },
  });

  if (!user || !user.isActive) redirect("/giris?pasif=1");
  if (!roles.includes(user.role)) redirect(roleHome(user.role));

  return { session, user };
}

export async function requireApprovedTeacher() {
  const result = await requireRole("TEACHER");
  if (!result.user.teacherApprovedAt) redirect("/ogretmen/bekliyor");
  return result;
}

export async function canManageCurriculumSubject(userId: string, subjectId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role !== "TEACHER") return false;
  const assignment = await prisma.teacherSubject.findUnique({
    where: { teacherId_subjectId: { teacherId: userId, subjectId } },
    select: { teacherId: true },
  });
  return Boolean(assignment);
}

export async function requireRoleApi(...roles: UserRole[]) {
  const session = await auth();
  if (!session?.user?.id) return { ok: false as const, status: 401 };
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true, isActive: true, teacherApprovedAt: true },
  });
  if (!user || !user.isActive) return { ok: false as const, status: 401 };
  if (!roles.includes(user.role)) return { ok: false as const, status: 403 };
  return { ok: true as const, user, session };
}
