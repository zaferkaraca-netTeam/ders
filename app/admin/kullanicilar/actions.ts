"use server";

import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { sendSetPasswordEmail } from "@/lib/auth-tokens";
import { canonicalEmail, normalizeEmail } from "@/lib/email-utils";

function back(message: string): never {
  redirect(`/admin/kullanicilar?mesaj=${encodeURIComponent(message)}`);
}

async function adminActor() {
  const { user } = await requireRole("ADMIN");
  return user;
}

async function activeAdminCount() {
  return prisma.user.count({ where: { role: "ADMIN", isActive: true } });
}

export async function updateUserRole(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const role = String(formData.get("role") || "") as UserRole;
  if (!userId || !["ADMIN", "TEACHER", "STUDENT"].includes(role)) back("Geçersiz rol.");
  if (userId === actor.id && role !== "ADMIN") back("Kendi admin rolünü kaldıramazsın.");

  const before = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true, teacherApprovedAt: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  if (before.role === "ADMIN" && before.isActive && role !== "ADMIN" && (await activeAdminCount()) <= 1) {
    back("Son aktif adminin rolü düşürülemez.");
  }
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
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true, teacherApprovedAt: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  if (before.role === "ADMIN" && before.isActive && (await activeAdminCount()) <= 1) {
    back("Son aktif adminin rolü düşürülemez.");
  }
  await prisma.user.update({ where: { id: userId }, data: { role: "TEACHER", teacherApprovedAt: new Date() } });
  await writeAudit({ actorId: actor.id, action: "admin.teacher.approve", entityType: "User", entityId: userId, before, after: { role: "TEACHER" } });
  revalidatePath("/admin/kullanicilar");
  back("Öğretmen onaylandı.");
}

export async function toggleUserActive(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  if (userId === actor.id) back("Kendi hesabını askıya alamazsın.");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { isActive: true, role: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  if (before.role === "ADMIN" && before.isActive && (await activeAdminCount()) <= 1) {
    back("Son aktif admin askıya alınamaz.");
  }
  await prisma.user.update({ where: { id: userId }, data: { isActive: !before.isActive } });
  await writeAudit({ actorId: actor.id, action: "admin.user.toggle_active", entityType: "User", entityId: userId, before, after: { isActive: !before.isActive } });
  revalidatePath("/admin/kullanicilar");
  back(before.isActive ? "Kullanıcı askıya alındı." : "Kullanıcı aktifleştirildi.");
}

export async function deleteUser(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const confirmEmail = String(formData.get("confirmEmail") || "").trim().toLowerCase();
  if (userId === actor.id) back("Kendi hesabını silemezsin.");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, role: true, isActive: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  if (!before.email || confirmEmail !== before.email.toLowerCase()) back("Silmek için kullanıcının e-postasını aynen yazmalısın.");
  if (before.role === "ADMIN" && before.isActive && (await activeAdminCount()) <= 1) {
    back("Son aktif admin silinemez.");
  }
  if (before.role === "TEACHER" && (await prisma.classroom.count({ where: { teacherId: userId } })) > 0) {
    back("Sınıfı olan öğretmen silinemez; önce sınıfları devredin veya kapatın.");
  }
  await prisma.user.delete({ where: { id: userId } });
  await writeAudit({ actorId: actor.id, action: "admin.user.delete", entityType: "User", entityId: userId, before });
  revalidatePath("/admin/kullanicilar");
  back("Kullanıcı silindi.");
}

export async function createInternalUser(formData: FormData) {
  const actor = await adminActor();
  const name = String(formData.get("name") || "").trim();
  const email = canonicalEmail(String(formData.get("email") || ""));
  const normalizedEmail = normalizeEmail(email);
  const role = String(formData.get("role") || "") as UserRole;
  if (!name || !email || !["TEACHER", "ADMIN"].includes(role)) back("Ad, e-posta ve geçerli rol zorunlu.");
  const existing = await prisma.user.findFirst({ where: { OR: [{ email }, { normalizedEmail }] } });
  if (existing) back("Bu e-posta (normalleştirilmiş adres dahil) zaten kayıtlı.");
  const user = await prisma.user.create({
    data: {
      name,
      email,
      normalizedEmail,
      role,
      isActive: true,
      teacherApprovedAt: role === "TEACHER" ? new Date() : null,
    },
  });
  await sendSetPasswordEmail({ userId: user.id, email, name, type: "SET_PASSWORD", hours: 48 });
  await writeAudit({ actorId: actor.id, action: "admin.user.create", entityType: "User", entityId: user.id, after: { email, role } });
  revalidatePath("/admin/kullanicilar");
  back("Kullanıcı oluşturuldu; şifre belirleme bağlantısı gönderildi.");
}

export async function updateUserEmail(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const email = canonicalEmail(String(formData.get("email") || ""));
  const normalizedEmail = normalizeEmail(email);
  if (!userId || !email || !email.includes("@")) back("Geçerli e-posta zorunlu.");
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, normalizedEmail: true } });
  if (!before) back("Kullanıcı bulunamadı.");
  const clash = await prisma.user.findFirst({ where: { id: { not: userId }, OR: [{ email }, { normalizedEmail }] }, select: { email: true } });
  if (clash) back("Bu e-posta (normalleştirilmiş adres dahil) başka hesapta kullanılıyor.");
  await prisma.user.update({ where: { id: userId }, data: { email, normalizedEmail } });
  await writeAudit({ actorId: actor.id, action: "admin.user.email_change", entityType: "User", entityId: userId, before, after: { email, normalizedEmail } });
  revalidatePath("/admin/kullanicilar");
  back("E-posta güncellendi.");
}

export async function approveStudentRegistration(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const profile = await prisma.studentProfile.findUnique({ where: { userId }, select: { id: true, adminApprovalStatus: true } });
  if (!profile) back("Öğrenci profili bulunamadı.");
  await prisma.studentProfile.update({ where: { id: profile.id }, data: { adminApprovalStatus: "APPROVED" } });
  await writeAudit({ actorId: actor.id, action: "admin.student_registration.approve", entityType: "StudentProfile", entityId: profile.id, before: { status: profile.adminApprovalStatus }, after: { status: "APPROVED" } });
  revalidatePath("/admin/kullanicilar");
  back("Öğrenci kaydı onaylandı.");
}
