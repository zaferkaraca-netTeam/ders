import { prisma } from "@/lib/db";
import { sendGuardianConsentEmail } from "@/lib/mail";
import { createToken, guardianConsentExpiry, hashToken } from "@/lib/tokens";

export function guardianConsentUrl(token: string): string {
  const base = (process.env.AUTH_URL || "https://ders.zk.net.tr").replace(/\/$/, "");
  return `${base}/veli/onay/${encodeURIComponent(token)}`;
}

export async function createGuardianConsentToken(): Promise<{
  token: string;
  hash: string;
  expiresAt: Date;
}> {
  const token = createToken();
  return { token, hash: hashToken(token), expiresAt: guardianConsentExpiry(7) };
}

export async function sendGuardianConsentEmailForGuardian(guardianId: string, studentName: string): Promise<void> {
  const guardian = await prisma.guardian.findUnique({ where: { id: guardianId } });
  if (!guardian) return;
  const { token, hash, expiresAt } = await createGuardianConsentToken();
  await prisma.guardian.update({
    where: { id: guardian.id },
    data: { consentTokenHash: hash, consentTokenExpiresAt: expiresAt },
  });
  await sendGuardianConsentEmail({
    to: guardian.email,
    guardianName: guardian.fullName,
    studentName,
    consentUrl: guardianConsentUrl(token),
  });
}

export async function sendGuardianConsentForStudent(studentId: string): Promise<boolean> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: { user: { select: { name: true, email: true } }, guardians: { take: 1 } },
  });
  if (!profile?.guardians[0]) return false;
  await sendGuardianConsentEmailForGuardian(profile.guardians[0].id, profile.user.name || "Öğrenci");
  return true;
}
