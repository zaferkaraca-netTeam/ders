"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { getRequestIp } from "@/lib/request-ip";
import { consumeRateLimit, rateLimitKey } from "@/lib/rate-limit";
import { hashToken } from "@/lib/tokens";

export async function answerGuardianConsent(formData: FormData) {
  const token = String(formData.get("token") || "");
  const decision = String(formData.get("decision") || "");
  const ip = await getRequestIp();
  const tokenHash = hashToken(token);

  if (!(await consumeRateLimit(rateLimitKey("guardian-consent", ip, tokenHash)))) {
    redirect("/veli/onay/sonuc?durum=limit");
  }
  if (!["APPROVED", "REJECTED"].includes(decision)) {
    redirect("/veli/onay/sonuc?durum=gecersiz");
  }

  const guardian = await prisma.guardian.findUnique({
    where: { consentTokenHash: tokenHash },
    include: { student: { include: { user: { select: { name: true } } } } },
  });
  if (!guardian || !guardian.consentTokenExpiresAt || guardian.consentTokenExpiresAt < new Date()) {
    redirect("/veli/onay/sonuc?durum=suresi-dolmus");
  }

  await prisma.guardian.update({
    where: { id: guardian.id },
    data: {
      consentStatus: decision === "APPROVED" ? "APPROVED" : "REJECTED",
      consentedAt: new Date(),
      consentTokenHash: null,
      consentTokenExpiresAt: null,
    },
  });
  await writeAudit({
    action: decision === "APPROVED" ? "guardian.consent.approve" : "guardian.consent.reject",
    entityType: "Guardian",
    entityId: guardian.id,
    ip,
    after: { status: decision, studentId: guardian.studentId },
  });

  redirect(`/veli/onay/sonuc?durum=${decision === "APPROVED" ? "onaylandi" : "reddedildi"}`);
}
