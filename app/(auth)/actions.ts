"use server";

import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { prisma } from "@/lib/db";
import { getStudentSignupEnabled } from "@/lib/flags";
import { getRequestIp } from "@/lib/request-ip";
import { consumeRateLimits, MINUTE } from "@/lib/rate-limit";
import { verifyTurnstile, turnstileRequiredInProduction } from "@/lib/turnstile";
import { createToken, hashToken } from "@/lib/tokens";
import { sendGuardianConsentEmailForGuardian } from "@/lib/guardian";
import { canonicalEmail, normalizeEmail } from "@/lib/email-utils";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

export type AuthFormState = { error?: string };

export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!(await getStudentSignupEnabled()) || turnstileRequiredInProduction()) {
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

  const { name, password, guardianName, guardianRelation, guardianEmail, guardianPhone, classCode } = parsed.data;
  const email = canonicalEmail(parsed.data.email);
  const normalizedCode = classCode?.trim().toUpperCase() || null;
  const ip = await getRequestIp();

  if (!(await consumeRateLimits({ scope: "register", ip, identity: email, ipLimit: 5, identityLimit: 5, comboLimit: 5, windowMs: 60 * MINUTE }))) {
    return { error: "Çok fazla kayıt denemesi. Lütfen daha sonra tekrar dene." };
  }
  if (normalizedCode && !(await consumeRateLimits({ scope: "classcode", ip, identity: normalizedCode, ipLimit: 10, identityLimit: 10, comboLimit: 10, windowMs: 15 * MINUTE }))) {
    return { error: "Çok fazla sınıf kodu denemesi. 15 dakika sonra tekrar dene." };
  }
  if (!(await verifyTurnstile(formData.get("cf-turnstile-response")))) {
    return { error: "Güvenlik doğrulaması başarısız. Sayfayı yenileyip tekrar dene." };
  }

  const classroom = normalizedCode
    ? await prisma.classroom.findUnique({
        where: { joinCode: normalizedCode },
        select: { id: true, isActive: true },
      })
    : null;
  if (normalizedCode && (!classroom || !classroom.isActive)) {
    return { error: "Sınıf kodu geçersiz veya pasif." };
  }

  const normalizedStudentEmail = normalizeEmail(email);
  const normalizedGuardianEmail = normalizeEmail(guardianEmail);
  const existingStudent = await prisma.user.findFirst({ where: { OR: [{ email }, { normalizedEmail: normalizedStudentEmail }] }, select: { id: true } });
  if (existingStudent) return { error: "Bu e-posta ile zaten bir hesap var." };
  if (normalizedStudentEmail === normalizedGuardianEmail) {
    return { error: "Veli e-postası öğrencinin kendi e-postası olamaz." };
  }
  const guardianUsage = await prisma.guardian.count({ where: { normalizedEmail: normalizedGuardianEmail } });
  const adminApprovalStatus = guardianUsage >= 5 ? "PENDING" : "NOT_REQUIRED";
  const consentToken = createToken();
  const subscriptionToken = createToken();
  const consentTokenHash = hashToken(consentToken);
  const consentTokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name,
          email,
          normalizedEmail: normalizedStudentEmail,
          passwordHash: await hash(password, 12),
          role: "STUDENT",
          isActive: true,
          profile: {
            create: {
              levelId: null,
              adminApprovalStatus,
              agentName: "Arkadaş",
              agentAvatar: "🦊",
              kvkkAcceptedAt: new Date(),
              onboardingCompleted: false,
              guardians: {
                create: {
                  fullName: guardianName,
                  relation: guardianRelation,
                  email: guardianEmail,
                  normalizedEmail: normalizedGuardianEmail,
                  phone: guardianPhone || null,
                  consentTokenHash,
                  consentTokenExpiresAt,
                  subscriptionTokenHash: hashToken(subscriptionToken),
                },
              },
            },
          },
        },
        include: { profile: { include: { guardians: true } } },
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
          ip,
          after: { role: "STUDENT", classroomId: classroom?.id ?? null, hasGuardian: true },
        },
      });

      return user;
    });

    const guardian = created.profile?.guardians[0];
    if (guardian) {
      await sendGuardianConsentEmailForGuardian(guardian.id, created.name || "Öğrenci").catch((error) => {
        console.error("guardian_consent_email_failed", error);
      });
    }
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

  const ip = await getRequestIp();
  if (!(await verifyTurnstile(formData.get("cf-turnstile-response")))) {
    return { error: "Güvenlik doğrulaması başarısız. Sayfayı yenileyip tekrar dene." };
  }
  if (!(await consumeRateLimits({ scope: "login", ip, identity: parsed.data.email, ipLimit: 30, identityLimit: 10, comboLimit: 10, windowMs: 15 * MINUTE }))) {
    return { error: "Çok fazla giriş denemesi. 15 dakika sonra tekrar dene." };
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
