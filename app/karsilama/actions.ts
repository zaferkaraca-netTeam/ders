"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { GuardianRelation } from "@prisma/client";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { getStudentSignupEnabled } from "@/lib/flags";
import { sendGuardianConsentForStudent } from "@/lib/guardian";
import { normalizeEmail } from "@/lib/email-utils";
import { getRequestIp } from "@/lib/request-ip";
import { publishedSubjectWhere } from "@/lib/curriculum";
import { createToken, hashToken } from "@/lib/tokens";
import { onboardingSchema } from "@/lib/validation/auth";

export type OnboardingState = { error?: string };

export async function completeOnboarding(
  _prevState: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  if (!(await getStudentSignupEnabled())) return { error: "Öğrenci alanı şu anda kapalı." };
  const { user } = await requireRole("STUDENT");
  const ip = await getRequestIp();

  const parsed = onboardingSchema.safeParse({
    levelId: formData.get("levelId"),
    subjectIds: formData.getAll("subjectIds"),
    agentName: formData.get("agentName"),
    agentAvatar: formData.get("agentAvatar"),
    guardianName: formData.get("guardianName") || undefined,
    guardianRelation: formData.get("guardianRelation") || undefined,
    guardianEmail: formData.get("guardianEmail") || "",
    guardianPhone: formData.get("guardianPhone") || "",
    kvkk: formData.get("kvkk") || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Seçimlerini kontrol et." };
  }

  const level = await prisma.level.findFirst({
    where: { id: parsed.data.levelId, status: "PUBLISHED", educationSystem: { status: "PUBLISHED" } },
    select: { id: true, name: true, educationSystemId: true },
  });
  if (!level) return { error: "Seçtiğin seviye yayında değil." };

  const subjects = await prisma.subject.findMany({
    where: publishedSubjectWhere({ levelId: level.id, id: { in: parsed.data.subjectIds } }),
    select: { id: true },
  });
  if (subjects.length !== parsed.data.subjectIds.length) {
    return { error: "Seçtiğin derslerden biri bu seviyede yayında değil." };
  }

  const existing = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: { guardians: true },
  });

  if (existing?.guardians.some((g) => g.consentStatus === "APPROVED")) {
    // already approved; just update level/subjects below
  } else if (existing?.guardians.length) {
    return { error: "Veli onayı bekleniyor." };
  }

  const needsGuardian = !existing || existing.guardians.length === 0;
  const normalizedStudentEmail = normalizeEmail(user.email || "");
  const normalizedGuardianEmail = normalizeEmail(parsed.data.guardianEmail || "");
  if (needsGuardian) {
    if (parsed.data.kvkk !== "on" || !parsed.data.guardianName || !parsed.data.guardianRelation || !parsed.data.guardianEmail) {
      return { error: "Veli bilgisi ve KVKK onayı zorunlu." };
    }
    if (normalizedGuardianEmail === normalizedStudentEmail) {
      return { error: "Veli e-postası öğrencinin kendi e-postası olamaz." };
    }
  }
  const guardianUsage = needsGuardian ? await prisma.guardian.count({ where: { normalizedEmail: normalizedGuardianEmail } }) : 0;

  const consentToken = needsGuardian ? createToken() : null;
  const subscriptionToken = needsGuardian ? createToken() : null;

  const profile = await prisma.$transaction(async (tx) => {
    const saved = existing
      ? await tx.studentProfile.update({
          where: { id: existing.id },
          data: {
            educationSystemId: level.educationSystemId,
            levelId: level.id,
            agentName: parsed.data.agentName,
            agentAvatar: parsed.data.agentAvatar,
            onboardingCompleted: true,
            adminApprovalStatus: guardianUsage >= 5 ? "PENDING" : "NOT_REQUIRED",
            ...(needsGuardian ? {
              guardians: {
                create: {
                  fullName: parsed.data.guardianName!,
                  relation: parsed.data.guardianRelation as GuardianRelation,
                  email: parsed.data.guardianEmail!,
                  normalizedEmail: normalizedGuardianEmail,
                  phone: parsed.data.guardianPhone || null,
                  consentTokenHash: hashToken(consentToken!),
                  consentTokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                  subscriptionTokenHash: hashToken(subscriptionToken!),
                },
              },
            } : {}),
          },
        })
      : await tx.studentProfile.create({
          data: {
            userId: user.id,
            educationSystemId: level.educationSystemId,
            levelId: level.id,
            agentName: parsed.data.agentName,
            agentAvatar: parsed.data.agentAvatar,
            kvkkAcceptedAt: new Date(),
            adminApprovalStatus: guardianUsage >= 5 ? "PENDING" : "NOT_REQUIRED",
            onboardingCompleted: true,
            guardians: {
              create: {
                fullName: parsed.data.guardianName!,
                relation: parsed.data.guardianRelation as GuardianRelation,
                email: parsed.data.guardianEmail!,
                normalizedEmail: normalizedGuardianEmail,
                phone: parsed.data.guardianPhone || null,
                consentTokenHash: hashToken(consentToken!),
                consentTokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                subscriptionTokenHash: hashToken(subscriptionToken!),
              },
            },
          },
          include: { guardians: true },
        });

    await tx.studentSubject.deleteMany({ where: { profileId: saved.id } });
    await tx.studentSubject.createMany({
      data: subjects.map((subject) => ({ profileId: saved.id, subjectId: subject.id })),
      skipDuplicates: true,
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "student.onboarding.complete",
        entityType: "StudentProfile",
        entityId: saved.id,
        ip,
        after: { levelId: level.id, subjectIds: subjects.map((s) => s.id) },
      },
    });
    return saved;
  });

  revalidatePath("/ana-sayfa");
  if (needsGuardian) {
    await sendGuardianConsentForStudent(profile.id).catch((error) => console.error("guardian_consent_email_failed", error));
    redirect("/veli-onayi-bekleniyor");
  }

  redirect("/ana-sayfa");
}
