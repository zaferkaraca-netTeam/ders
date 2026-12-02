"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { studentSignupEnabled } from "@/lib/flags";
import { onboardingSchema } from "@/lib/validation/auth";

export type OnboardingState = { error?: string };

export async function completeOnboarding(
  _prevState: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  if (!studentSignupEnabled()) {
    return { error: "Öğrenci alanı şu anda kapalı." };
  }
  const { user } = await requireRole("STUDENT");

  const parsed = onboardingSchema.safeParse({
    level: formData.get("level"),
    subjectIds: formData.getAll("subjectIds"),
    agentName: formData.get("agentName"),
    agentAvatar: formData.get("agentAvatar"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Seçimlerini kontrol et." };
  }

  const subjects = await prisma.subject.findMany({
    where: {
      id: { in: parsed.data.subjectIds },
      level: parsed.data.level,
      status: "PUBLISHED",
    },
    select: { id: true },
  });

  if (subjects.length !== parsed.data.subjectIds.length) {
    return { error: "Seçtiğin derslerden biri bu seviyede yayında değil." };
  }

  const existing = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, level: true, agentName: true },
  });

  const profile = await prisma.studentProfile.upsert({
    where: { userId: user.id },
    update: {
      level: parsed.data.level,
      agentName: parsed.data.agentName,
      agentAvatar: parsed.data.agentAvatar,
      onboardingCompleted: true,
    },
    create: {
      userId: user.id,
      level: parsed.data.level,
      agentName: parsed.data.agentName,
      agentAvatar: parsed.data.agentAvatar,
      onboardingCompleted: true,
    },
  });

  await prisma.studentSubject.deleteMany({ where: { profileId: profile.id } });
  await prisma.studentSubject.createMany({
    data: subjects.map((subject) => ({ profileId: profile.id, subjectId: subject.id })),
    skipDuplicates: true,
  });

  await writeAudit({
    actorId: user.id,
    action: "student.onboarding.complete",
    entityType: "StudentProfile",
    entityId: profile.id,
    before: existing
      ? { level: existing.level, agentName: existing.agentName }
      : undefined,
    after: {
      level: profile.level,
      agentName: profile.agentName,
      subjectIds: subjects.map((subject) => subject.id),
    },
  });

  revalidatePath("/ana-sayfa");
  redirect("/ana-sayfa");
}
