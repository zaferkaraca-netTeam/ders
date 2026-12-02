"use server";

import type { ContentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

function text(f: FormData, k: string) { return String(f.get(k) || "").trim(); }
function status(f: FormData): ContentStatus {
  const v = text(f, "status") as ContentStatus;
  return ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(v) ? v : "DRAFT";
}
function back(message: string, error = false): never {
  redirect(`/admin/egitim-sistemleri?${error ? "hata" : "mesaj"}=${encodeURIComponent(message)}`);
}
async function actor() { return (await requireRole("ADMIN")).user; }

export async function createEducationSystem(f: FormData) {
  const user = await actor();
  const name = text(f, "name");
  if (!name) back("Ad zorunlu.", true);
  try {
    const system = await prisma.educationSystem.create({
      data: { name, countryCode: text(f, "countryCode") || "TR", language: text(f, "language") || "tr", order: Number(f.get("order") || 0), status: status(f) },
    });
    await writeAudit({ actorId: user.id, action: "admin.education_system.create", entityType: "EducationSystem", entityId: system.id, after: { name } });
  } catch { back("Eğitim sistemi oluşturulamadı; ad benzersiz olmalı.", true); }
  revalidatePath("/admin/egitim-sistemleri");
  revalidatePath("/admin/mufredat");
  back("Eğitim sistemi oluşturuldu.");
}

export async function updateEducationSystem(f: FormData) {
  const user = await actor();
  const id = text(f, "id");
  const before = await prisma.educationSystem.findUnique({ where: { id }, select: { name: true, order: true, status: true } });
  if (!before) back("Eğitim sistemi bulunamadı.", true);
  await prisma.educationSystem.update({
    where: { id },
    data: { name: text(f, "name") || before.name, countryCode: text(f, "countryCode") || "TR", language: text(f, "language") || "tr", order: Number(f.get("order") || before.order), status: status(f) },
  });
  await writeAudit({ actorId: user.id, action: "admin.education_system.update", entityType: "EducationSystem", entityId: id, before });
  revalidatePath("/admin/egitim-sistemleri");
  revalidatePath("/admin/mufredat");
  back("Eğitim sistemi güncellendi.");
}

export async function deleteEducationSystem(f: FormData) {
  const user = await actor();
  const id = text(f, "id");
  const before = await prisma.educationSystem.findUnique({ where: { id }, select: { name: true } });
  if (!before) back("Eğitim sistemi bulunamadı.", true);
  try {
    await prisma.educationSystem.delete({ where: { id } });
    await writeAudit({ actorId: user.id, action: "admin.education_system.delete", entityType: "EducationSystem", entityId: id, before });
  } catch { back("Bağlı seviye/öğrenci olduğu için silinemedi.", true); }
  revalidatePath("/admin/egitim-sistemleri");
  revalidatePath("/admin/mufredat");
  back("Eğitim sistemi silindi.");
}
