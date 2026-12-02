"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { onboardingSchema } from "@/lib/validation/auth";

export type OnboardingState = { error?: string };

export async function completeOnboarding(
  _prevState: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Oturum bulunamadı. Tekrar giriş yap." };

  const parsed = onboardingSchema.safeParse({
    grade: formData.get("grade"),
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
      grade: parsed.data.grade,
      isActive: true,
    },
    select: { id: true },
  });

  if (subjects.length !== parsed.data.subjectIds.length) {
    return { error: "Seçtiğin derslerden biri bu sınıf seviyesinde yok." };
  }

  await prisma.$transaction([
    prisma.studentProfile.upsert({
      where: { userId: session.user.id },
      update: {
        grade: parsed.data.grade,
        agentName: parsed.data.agentName,
        agentAvatar: parsed.data.agentAvatar,
        onboardingCompleted: true,
      },
      create: {
        userId: session.user.id,
        grade: parsed.data.grade,
        agentName: parsed.data.agentName,
        agentAvatar: parsed.data.agentAvatar,
        onboardingCompleted: true,
      },
    }),
    prisma.studentSubject.deleteMany({
      where: { profile: { userId: session.user.id } },
    }),
  ]);

  const profile = await prisma.studentProfile.findUniqueOrThrow({
    where: { userId: session.user.id },
    select: { id: true },
  });

  await prisma.studentSubject.createMany({
    data: subjects.map((subject) => ({
      profileId: profile.id,
      subjectId: subject.id,
    })),
    skipDuplicates: true,
  });

  revalidatePath("/ana-sayfa");
  redirect("/ana-sayfa");
}
