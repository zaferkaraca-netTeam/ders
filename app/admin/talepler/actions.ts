"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

export async function resolveCurriculumRequest(formData: FormData) {
  const { user } = await requireRole("ADMIN");
  const id = String(formData.get("id") || "");
  const before = await prisma.curriculumRequest.findUnique({ where: { id }, select: { resolved: true } });
  if (!before) redirect("/admin/talepler?hata=bulunamadi");
  await prisma.curriculumRequest.update({ where: { id }, data: { resolved: true } });
  await writeAudit({ actorId: user.id, action: "admin.curriculum_request.resolve", entityType: "CurriculumRequest", entityId: id, before, after: { resolved: true } });
  revalidatePath("/admin/talepler");
  redirect("/admin/talepler?mesaj=cozuldu");
}
