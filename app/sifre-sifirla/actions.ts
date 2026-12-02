"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { sendSetPasswordEmail } from "@/lib/auth-tokens";
import { canonicalEmail } from "@/lib/email-utils";
import { getRequestIp } from "@/lib/request-ip";
import { consumeRateLimits, MINUTE } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

export async function requestPasswordReset(formData: FormData) {
  const email = canonicalEmail(String(formData.get("email") || ""));
  const ip = await getRequestIp();
  if (!(await verifyTurnstile(formData.get("cf-turnstile-response")))) {
    redirect("/sifre-sifirla?mesaj=gonderildi");
  }
  if (!(await consumeRateLimits({ scope: "password-reset", ip, identity: email, ipLimit: 10, identityLimit: 10, comboLimit: 10, windowMs: 15 * MINUTE }))) {
    redirect("/sifre-sifirla?mesaj=gonderildi");
  }
  const user = email ? await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, name: true, isActive: true } }) : null;
  if (user?.isActive) {
    await sendSetPasswordEmail({ userId: user.id, email: user.email || email, name: user.name, type: "PASSWORD_RESET", hours: 1 }).catch((error) => console.error("password_reset_email_failed", error));
  }
  redirect("/sifre-sifirla?mesaj=gonderildi");
}
