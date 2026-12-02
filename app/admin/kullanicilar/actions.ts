"use server";

import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { sendSetPasswordEmail } from "@/lib/auth-tokens";
import { canonicalEmail, normalizeEmail } from "@/lib/email-utils";
import { createToken, hashToken } from "@/lib/tokens";
import { sendGuardianConsentEmailForGuardian } from "@/lib/guardian";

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

export async function updateStudentPlacement(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const levelId = String(formData.get("levelId") || "");
  const classroomId = String(formData.get("classroomId") || "");
  const profile = await prisma.studentProfile.findUnique({ where: { userId }, select: { id: true, levelId: true } });
  if (!profile) back("Öğrenci profili bulunamadı.");
  const level = levelId ? await prisma.level.findUnique({ where: { id: levelId }, select: { id: true, educationSystemId: true } }) : null;
  if (levelId && !level) back("Seçilen seviye bulunamadı.");
  if (classroomId) {
    const classroom = await prisma.classroom.findUnique({ where: { id: classroomId }, select: { id: true, levelId: true } });
    if (!classroom) back("Seçilen sınıf bulunamadı.");
    if (levelId && classroom.levelId !== levelId) back("Sınıf ile seviye uyuşmuyor.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.studentProfile.update({
      where: { id: profile.id },
      data: { levelId: level?.id || null, educationSystemId: level?.educationSystemId || null },
    });
    await tx.enrollment.deleteMany({ where: { studentProfileId: profile.id } });
    if (classroomId) await tx.enrollment.create({ data: { studentProfileId: profile.id, classroomId } });
  });
  await writeAudit({ actorId: actor.id, action: "admin.student.placement", entityType: "StudentProfile", entityId: profile.id, before: { levelId: profile.levelId }, after: { levelId, classroomId: classroomId || null } });
  revalidatePath("/admin/kullanicilar");
  revalidatePath("/admin/siniflar");
  back("Öğrencinin seviye/sınıf bilgisi güncellendi.");
}

export async function assignGuardian(formData: FormData) {
  const actor = await adminActor();
  const userId = String(formData.get("userId") || "");
  const fullName = String(formData.get("guardianName") || "").trim();
  const email = canonicalEmail(String(formData.get("guardianEmail") || ""));
  const normalizedEmail = normalizeEmail(email);
  const relation = String(formData.get("guardianRelation") || "OTHER");
  const phone = String(formData.get("guardianPhone") || "").trim() || null;
  if (!userId || !fullName || !email.includes("@")) back("Veli adı ve geçerli e-posta zorunlu.");
  if (!["MOTHER", "FATHER", "OTHER"].includes(relation)) back("Veli yakınlığı geçersiz.");
  const profile = await prisma.studentProfile.findUnique({ where: { userId }, include: { guardians: { take: 1 }, user: { select: { name: true } } } });
  if (!profile) back("Öğrenci profili bulunamadı.");
  const existing = profile.guardians[0];
  let guardianId: string;
  if (existing) {
    const updated = await prisma.guardian.update({
      where: { id: existing.id },
      data: {
        fullName,
        email,
        normalizedEmail,
        relation: relation as "MOTHER" | "FATHER" | "OTHER",
        phone,
        consentStatus: "PENDING",
        consentedAt: null,
        consentTokenHash: null,
        consentTokenExpiresAt: null,
      },
    });
    guardianId = updated.id;
  } else {
    const created = await prisma.guardian.create({
      data: {
        studentId: profile.id,
        fullName,
        email,
        normalizedEmail,
        relation: relation as "MOTHER" | "FATHER" | "OTHER",
        phone,
        consentStatus: "PENDING",
        subscriptionTokenHash: hashToken(createToken()),
      },
    });
    guardianId = created.id;
  }
  await sendGuardianConsentEmailForGuardian(guardianId, profile.user.name || "Öğrenci").catch((error) => console.error("guardian_assign_mail_failed", error));
  await writeAudit({ actorId: actor.id, action: "admin.student.guardian_assign", entityType: "Guardian", entityId: guardianId, before: existing ? { email: existing.email } : undefined, after: { email, normalizedEmail } });
  revalidatePath("/admin/kullanicilar");
  back("Veli e-postası atandı; onay bağlantısı gönderildi.");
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
