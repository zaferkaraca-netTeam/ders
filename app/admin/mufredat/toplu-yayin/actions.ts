"use server";

import type { ContentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

function values(formData: FormData, key: string): string[] {
  return formData.getAll(key).map(String).filter(Boolean);
}

function targetStatus(formData: FormData): ContentStatus {
  return String(formData.get("status")) === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
}

async function resolveSubjectIds(educationSystemIds: string[], levelIds: string[], subjectIds: string[]) {
  const ids = new Set(subjectIds);
  if (levelIds.length > 0) {
    const rows = await prisma.subject.findMany({ where: { levelId: { in: levelIds } }, select: { id: true } });
    for (const row of rows) ids.add(row.id);
  }
  if (educationSystemIds.length > 0) {
    const rows = await prisma.subject.findMany({ where: { level: { educationSystemId: { in: educationSystemIds } } }, select: { id: true } });
    for (const row of rows) ids.add(row.id);
  }
  return [...ids];
}

async function countsFor(subjectIds: string[]) {
  const [subjects, units, topics, outcomes] = await Promise.all([
    prisma.subject.count({ where: { id: { in: subjectIds } } }),
    prisma.unit.count({ where: { subjectId: { in: subjectIds } } }),
    prisma.topic.count({ where: { unit: { subjectId: { in: subjectIds } } } }),
    prisma.outcome.count({ where: { subjectId: { in: subjectIds } } }),
  ]);
  return { subjects, units, topics, outcomes };
}

export async function previewBulkPublish(formData: FormData) {
  await requireRole("ADMIN");
  const educationSystemIds = values(formData, "educationSystemIds");
  const levelIds = values(formData, "levelIds");
  const subjectIds = values(formData, "subjectIds");
  const status = targetStatus(formData);
  const ids = await resolveSubjectIds(educationSystemIds, levelIds, subjectIds);
  if (ids.length === 0) redirect(`/admin/mufredat/toplu-yayin?hata=${encodeURIComponent("En az bir kademe, sınıf veya ders seç.")}`);
  const params = new URLSearchParams();
  params.set("preview", "1");
  params.set("status", status);
  ids.forEach((id) => params.append("subjectIds", id));
  redirect(`/admin/mufredat/toplu-yayin?${params.toString()}`);
}

export async function applyBulkPublish(formData: FormData) {
  const { user } = await requireRole("ADMIN");
  const subjectIds = values(formData, "subjectIds");
  const status = targetStatus(formData);
  if (subjectIds.length === 0) redirect(`/admin/mufredat/toplu-yayin?hata=${encodeURIComponent("Uygulanacak ders yok.")}`);
  const counts = await countsFor(subjectIds);
  await prisma.$transaction([
    prisma.subject.updateMany({ where: { id: { in: subjectIds } }, data: { status } }),
    prisma.unit.updateMany({ where: { subjectId: { in: subjectIds } }, data: { status } }),
    prisma.topic.updateMany({ where: { unit: { subjectId: { in: subjectIds } } }, data: { status } }),
    prisma.outcome.updateMany({ where: { subjectId: { in: subjectIds } }, data: { status } }),
  ]);
  await writeAudit({ actorId: user.id, action: "admin.curriculum.bulk_status", entityType: "Subject", after: { status, subjectIds: subjectIds.length, counts } });
  revalidatePath("/admin/mufredat");
  revalidatePath("/admin/mufredat/toplu-yayin");
  redirect(`/admin/mufredat/toplu-yayin?mesaj=${encodeURIComponent(`${counts.subjects} ders, ${counts.units} ünite, ${counts.topics} konu, ${counts.outcomes} kazanım ${status === "PUBLISHED" ? "yayına alındı" : "taslağa çekildi"}.`)}`);
}
