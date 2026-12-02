"use server";

import type { ContentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

function text(formData: FormData, key: string) { return String(formData.get(key) || "").trim(); }
function status(formData: FormData): ContentStatus {
  const value = text(formData, "status") as ContentStatus;
  return ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(value) ? value : "DRAFT";
}
function back(message: string, error = false): never {
  redirect(`/admin/seviyeler?${error ? "hata" : "mesaj"}=${encodeURIComponent(message)}`);
}
async function actor() { return (await requireRole("ADMIN")).user; }

export async function createLevel(formData: FormData) {
  const user = await actor();
  const name = text(formData, "name");
  const educationSystemId = text(formData, "educationSystemId");
  if (!name || !educationSystemId) back("Seviye adı ve eğitim sistemi zorunlu.", true);
  try {
    const level = await prisma.level.create({
      data: { educationSystemId, name, order: Number(formData.get("order") || 0), status: status(formData) },
    });
    await writeAudit({ actorId: user.id, action: "admin.level.create", entityType: "Level", entityId: level.id, after: { name } });
  } catch { back("Seviye oluşturulamadı; ad benzersiz olmalı.", true); }
  revalidatePath("/admin/seviyeler");
  revalidatePath("/admin/mufredat");
  back("Seviye oluşturuldu.");
}

export async function updateLevel(formData: FormData) {
  const user = await actor();
  const id = text(formData, "id");
  const before = await prisma.level.findUnique({ where: { id }, select: { name: true, order: true, status: true, educationSystemId: true } });
  if (!before) back("Seviye bulunamadı.", true);
  await prisma.level.update({
    where: { id },
    data: { name: text(formData, "name") || before.name, educationSystemId: text(formData, "educationSystemId") || before.educationSystemId, order: Number(formData.get("order") || before.order), status: status(formData) },
  });
  await writeAudit({ actorId: user.id, action: "admin.level.update", entityType: "Level", entityId: id, before });
  revalidatePath("/admin/seviyeler");
  revalidatePath("/admin/mufredat");
  back("Seviye güncellendi.");
}

export async function deleteLevel(formData: FormData) {
  const user = await actor();
  const id = text(formData, "id");
  const before = await prisma.level.findUnique({ where: { id }, select: { name: true } });
  if (!before) back("Seviye bulunamadı.", true);
  try {
    await prisma.level.delete({ where: { id } });
    await writeAudit({ actorId: user.id, action: "admin.level.delete", entityType: "Level", entityId: id, before });
  } catch { back("Ders, öğrenci veya sınıf bağlı olduğu için seviye silinemedi.", true); }
  revalidatePath("/admin/seviyeler");
  revalidatePath("/admin/mufredat");
  back("Seviye silindi.");
}
