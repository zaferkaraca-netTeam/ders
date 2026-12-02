"use server";

import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { prisma } from "@/lib/db";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

export type AuthFormState = { error?: string };

export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    guardianEmail: formData.get("guardianEmail"),
    kvkk: formData.get("kvkk"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Formu kontrol et." };
  }

  const { name, email, password, guardianEmail } = parsed.data;

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await hash(password, 12),
        role: "STUDENT",
        profile: {
          create: {
            grade: 5,
            agentName: "Arkadaş",
            agentAvatar: "🦊",
            guardianEmail: guardianEmail || null,
            kvkkAcceptedAt: new Date(),
            onboardingCompleted: false,
          },
        },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { error: "Bu e-posta ile zaten bir hesap var." };
    }
    return { error: "Hesap oluşturulamadı. Lütfen tekrar dene." };
  }

  try {
    await signIn("credentials", { email, password, redirectTo: "/karsilama" });
  } catch (error) {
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
      redirectTo: "/karsilama",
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
  await signIn("google", { redirectTo: "/karsilama" });
}
