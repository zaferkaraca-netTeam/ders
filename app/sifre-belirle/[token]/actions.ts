"use server";

import { hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/tokens";
import { writeAudit } from "@/lib/audit";
import { getRequestIp } from "@/lib/request-ip";

export async function setPasswordAction(formData: FormData) {
  const token = String(formData.get("token") || "");
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("passwordConfirm") || "");
  if (password.length < 8 || password !== confirm) {
    redirect(`/sifre-belirle/${encodeURIComponent(token)}?hata=1`);
  }
  const tokenHash = hashToken(token);
  const row = await prisma.actionToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true } } },
  });
  if (!row || row.usedAt || row.expiresAt < new Date()) {
    redirect("/sifre-belirle/gecersiz");
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash: await hash(password, 12) } }),
    prisma.actionToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  await writeAudit({ actorId: row.userId, action: "auth.password.set", entityType: "User", entityId: row.userId, ip: await getRequestIp() });
  redirect("/giris?bilgi=sifre");
}
