"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { sendGuardianConsentForStudent } from "@/lib/guardian";
import { getRequestIp } from "@/lib/request-ip";
import { consumeRateLimits, DAY } from "@/lib/rate-limit";

export async function resendGuardianConsent() {
  const { user } = await requireRole("STUDENT");
  const ip = await getRequestIp();
  if (!(await consumeRateLimits({ scope: "guardian-resend", ip, identity: user.id, ipLimit: 10, identityLimit: 3, comboLimit: 3, windowMs: DAY }))) {
    redirect("/veli-onayi-bekleniyor?hata=limit");
  }
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: { guardians: true },
  });
  const guardian = profile?.guardians[0];
  if (!profile || !guardian || guardian.consentStatus === "APPROVED") {
    redirect("/veli-onayi-bekleniyor?hata=uygun-degil");
  }
  await sendGuardianConsentForStudent(profile.id);
  await writeAudit({ actorId: user.id, action: "guardian.consent.resend", entityType: "Guardian", entityId: guardian.id, ip });
  redirect("/veli-onayi-bekleniyor?mesaj=gonderildi");
}
