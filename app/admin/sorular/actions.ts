"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

export async function setQuestionStatus(formData: FormData) {
  const { user } = await requireRole("ADMIN");
  const id = String(formData.get("id") || "");
  const status = String(formData.get("status") || "");
  if (!id || !["VERIFIED", "REJECTED", "PENDING"].includes(status)) return;
  const before = await prisma.question.findUnique({ where: { id }, select: { status: true } });
  if (!before) return;
  await prisma.question.update({ where: { id }, data: { status: status as "VERIFIED" | "REJECTED" | "PENDING", validatedAt: status === "VERIFIED" ? new Date() : null } });
  await writeAudit({ actorId: user.id, action: "admin.question.status", entityType: "Question", entityId: id, before, after: { status } });
  revalidatePath("/admin/sorular");
}
