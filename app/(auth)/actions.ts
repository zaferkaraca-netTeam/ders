"use server";

import { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { prisma } from "@/lib/db";
import { studentSignupEnabled } from "@/lib/flags";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

export type AuthFormState = { error?: string };


export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!studentSignupEnabled()) {
    return { error: "Öğrenci kaydı şu anda kapalı. Yönetici açtığında tekrar dene." };
  }

  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    guardianName: formData.get("guardianName"),
    guardianRelation: formData.get("guardianRelation"),
    guardianEmail: formData.get("guardianEmail"),
    guardianPhone: formData.get("guardianPhone"),
    classCode: formData.get("classCode"),
    kvkk: formData.get("kvkk"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formu kontrol et." };
  }

  const {
    name,
    email,
    password,
    guardianName,
    guardianRelation,
    guardianEmail,
    guardianPhone,
    classCode,
  } = parsed.data;
  const normalizedCode = classCode?.trim().toUpperCase() || null;

  const classroom = normalizedCode
    ? await prisma.classroom.findUnique({
        where: { joinCode: normalizedCode },
        select: { id: true, isActive: true },
      })
    : null;

  if (normalizedCode && (!classroom || !classroom.isActive)) {
    return { error: "Sınıf kodu geçersiz veya pasif." };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name,
          email,
          passwordHash: await hash(password, 12),
          role: "STUDENT",
          isActive: true,
          profile: {
            create: {
              level: "Belirtilmedi",
              agentName: "Arkadaş",
              agentAvatar: "🦊",
              kvkkAcceptedAt: new Date(),
              onboardingCompleted: false,
              guardians: {
                create: {
                  fullName: guardianName,
                  relation: guardianRelation,
                  email: guardianEmail,
                  phone: guardianPhone || null,
                  subscriptionToken: randomBytes(32).toString("base64url"),
                },
              },
            },
          },
        },
        include: { profile: true },
      });

      if (classroom && user.profile) {
        await tx.enrollment.create({
          data: { classroomId: classroom.id, studentProfileId: user.profile.id },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "user.register",
          entityType: "User",
          entityId: user.id,
          after: {
            role: "STUDENT",
            level: "Belirtilmedi",
            classroomId: classroom?.id ?? null,
            hasGuardian: true,
          },
        },
      });

      return user;
    });

    await signIn("credentials", { email: created.email!, password, redirectTo: "/" });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { error: "Bu e-posta ile zaten bir hesap var." };
    }
    if (error instanceof AuthError) {
      return { error: "Hesap oluşturuldu; giriş yapmak için tekrar dene." };
    }
    throw error;
  }

  return {};
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formu kontrol et." };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "E-posta veya şifre hatalı." };
    }
    throw error;
  }

  return {};
}

export async function googleAction() {
  await signIn("google", { redirectTo: "/" });
}
