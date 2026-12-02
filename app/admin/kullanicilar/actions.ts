"use server";

import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

function back(message: string): never {
  redirect(`/admin/kullanicilar?mesaj=${encodeURIComponent(message)}`);
}

async function adminActor() {
  const { user } = await requireRole("ADMIN");
  return user;
}

export async function updateUserRole(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const role = String(formData.get("role") || "") as UserRole;
  if (!userId || !["ADMIN", "TEACHER", "STUDENT"].includes(role)) back("Geçersiz rol.");
  if (userId === actor.id && role !== "ADMIN") back("Kendi admin rolünü kaldıramazsın.");

  const before = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, teacherApprovedAt: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  await prisma.user.update({
    where: { id: userId },
    data: {
      role,
      teacherApprovedAt: role === "TEACHER" ? (before.teacherApprovedAt ?? new Date()) : null,
    },
  });
  await writeAudit({ actorId: actor.id, action: "admin.user.role_change", entityType: "User", entityId: userId, before, after: { role } });
  revalidatePath("/admin/kullanicilar");
  back("Rol güncellendi.");
}

export async function approveTeacher(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, teacherApprovedAt: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  await prisma.user.update({ where: { id: userId }, data: { role: "TEACHER", teacherApprovedAt: new Date() } });
  await writeAudit({ actorId: actor.id, action: "admin.teacher.approve", entityType: "User", entityId: userId, before, after: { role: "TEACHER" } });
  revalidatePath("/admin/kullanicilar");
  back("Öğretmen onaylandı.");
}

export async function toggleUserActive(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  if (userId === actor.id) back("Kendi hesabını askıya alamazsın.");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { isActive: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  await prisma.user.update({ where: { id: userId }, data: { isActive: !before.isActive } });
  await writeAudit({ actorId: actor.id, action: "admin.user.toggle_active", entityType: "User", entityId: userId, before, after: { isActive: !before.isActive } });
  revalidatePath("/admin/kullanicilar");
  back(before.isActive ? "Kullanıcı askıya alındı." : "Kullanıcı aktifleştirildi.");
}

export async function deleteUser(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  if (userId === actor.id) back("Kendi hesabını silemezsin.");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, role: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  await prisma.user.delete({ where: { id: userId } });
  await writeAudit({ actorId: actor.id, action: "admin.user.delete", entityType: "User", entityId: userId, before });
  revalidatePath("/admin/kullanicilar");
  back("Kullanıcı silindi.");
}
