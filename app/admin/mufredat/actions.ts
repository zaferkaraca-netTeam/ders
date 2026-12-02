"use server";

import type { ContentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

const STATUSES: ContentStatus[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];

function text(formData: FormData, key: string): string {
  return String(formData.get(key) || "").trim();
}

function number(formData: FormData, key: string, fallback = 0): number {
  const value = Number(formData.get(key));
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

function status(formData: FormData): ContentStatus {
  const value = text(formData, "status") as ContentStatus;
  return STATUSES.includes(value) ? value : "DRAFT";
}

function slugify(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i")
    .replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function back(message: string, error = false): never {
  redirect(`/admin/mufredat?${error ? "hata" : "mesaj"}=${encodeURIComponent(message)}`);
}

async function actorId() {
  const { user } = await requireRole("ADMIN");
  return user.id;
}

export async function createSubject(formData: FormData) {
  const actor = await actorId();
  const levelId = text(formData, "levelId");
  const name = text(formData, "name");
  const slug = slugify(text(formData, "slug") || name);
  if (!levelId || !name || !slug) back("Seviye, ders adı ve slug zorunlu.", true);
  try {
    const subject = await prisma.subject.create({
      data: { levelId, name, slug, description: text(formData, "description") || null, status: status(formData) },
    });
    await writeAudit({ actorId: actor, action: "admin.curriculum.subject.create", entityType: "Subject", entityId: subject.id, after: { levelId, name, slug } });
  } catch {
    back("Ders oluşturulamadı; slug bu seviyede zaten var olabilir.", true);
  }
  revalidatePath("/admin/mufredat");
  back("Ders oluşturuldu.");
}

export async function updateSubject(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.subject.findUnique({ where: { id }, select: { name: true, levelId: true, status: true } });
  if (!before) back("Ders bulunamadı.", true);
  await prisma.subject.update({
    where: { id },
    data: {
      name: text(formData, "name") || before.name,
      levelId: text(formData, "levelId") || before.levelId,
      status: status(formData),
      description: text(formData, "description") || null,
    },
  });
  await writeAudit({ actorId: actor, action: "admin.curriculum.subject.update", entityType: "Subject", entityId: id, before, after: { status: status(formData) } });
  revalidatePath("/admin/mufredat");
  back("Ders güncellendi.");
}

export async function deleteSubject(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.subject.findUnique({ where: { id }, select: { name: true, levelId: true, status: true } });
  if (!before) back("Ders bulunamadı.", true);
  if (before.status !== "DRAFT") back("Yayınlanmış veya arşivlenmiş ders silinemez; yalnızca arşivlenebilir.", true);
  const [studentLinks, sets, notes, mnemonics, chats, questions] = await Promise.all([
    prisma.studentSubject.count({ where: { subjectId: id } }),
    prisma.questionSet.count({ where: { subjectId: id } }),
    prisma.note.count({ where: { topic: { unit: { subjectId: id } } } }),
    prisma.mnemonic.count({ where: { topic: { unit: { subjectId: id } } } }),
    prisma.chatSession.count({ where: { topic: { unit: { subjectId: id } } } }),
    prisma.question.count({ where: { outcome: { topic: { unit: { subjectId: id } } } } }),
  ]);
  if (studentLinks + sets + notes + mnemonics + chats + questions > 0) back("Öğrenci verisi veya içerik bağlı olduğu için ders silinemez.", true);
  await prisma.subject.delete({ where: { id } });
  await writeAudit({ actorId: actor, action: "admin.curriculum.subject.delete", entityType: "Subject", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Ders silindi.");
}

export async function createUnit(formData: FormData) {
  const actor = await actorId();
  const subjectId = text(formData, "subjectId");
  const title = text(formData, "title");
  if (!subjectId || !title) back("Ünite adı zorunlu.", true);
  const unit = await prisma.unit.create({
    data: { subjectId, title, order: number(formData, "order"), status: status(formData) },
  });
  await writeAudit({ actorId: actor, action: "admin.curriculum.unit.create", entityType: "Unit", entityId: unit.id, after: { title } });
  revalidatePath("/admin/mufredat");
  back("Ünite eklendi.");
}

export async function updateUnit(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.unit.findUnique({ where: { id }, select: { title: true, order: true, status: true } });
  if (!before) back("Ünite bulunamadı.", true);
  await prisma.unit.update({
    where: { id },
    data: { title: text(formData, "title") || before.title, order: number(formData, "order", before.order), status: status(formData) },
  });
  await writeAudit({ actorId: actor, action: "admin.curriculum.unit.update", entityType: "Unit", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Ünite güncellendi.");
}

export async function deleteUnit(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.unit.findUnique({ where: { id }, select: { title: true, status: true } });
  if (!before) back("Ünite bulunamadı.", true);
  if (before.status !== "DRAFT") back("Yayınlanmış ünite silinemez; yalnızca arşivlenebilir.", true);
  const [sets, notes, mnemonics, chats, questions] = await Promise.all([
    prisma.questionSet.count({ where: { topic: { unitId: id } } }),
    prisma.note.count({ where: { topic: { unitId: id } } }),
    prisma.mnemonic.count({ where: { topic: { unitId: id } } }),
    prisma.chatSession.count({ where: { topic: { unitId: id } } }),
    prisma.question.count({ where: { outcome: { topic: { unitId: id } } } }),
  ]);
  if (sets + notes + mnemonics + chats + questions > 0) back("Öğrenci verisi veya içerik bağlı olduğu için ünite silinemez.", true);
  await prisma.unit.delete({ where: { id } });
  await writeAudit({ actorId: actor, action: "admin.curriculum.unit.delete", entityType: "Unit", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Ünite silindi.");
}

export async function createTopic(formData: FormData) {
  const actor = await actorId();
  const unitId = text(formData, "unitId");
  const title = text(formData, "title");
  if (!unitId || !title) back("Konu adı zorunlu.", true);
  const topic = await prisma.topic.create({
    data: {
      unitId,
      title,
      order: number(formData, "order"),
      status: status(formData),
      examQuestionCount: number(formData, "examQuestionCount", 10),
      examDurationMinutes: number(formData, "examDurationMinutes", 20),
      retentionInterval: number(formData, "retentionInterval", 3),
    },
  });
  await writeAudit({ actorId: actor, action: "admin.curriculum.topic.create", entityType: "Topic", entityId: topic.id, after: { title } });
  revalidatePath("/admin/mufredat");
  back("Konu eklendi.");
}

export async function updateTopic(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.topic.findUnique({ where: { id }, select: { title: true, status: true } });
  if (!before) back("Konu bulunamadı.", true);
  await prisma.topic.update({
    where: { id },
    data: {
      title: text(formData, "title") || before.title,
      order: number(formData, "order"),
      status: status(formData),
      examQuestionCount: number(formData, "examQuestionCount", 10),
      examDurationMinutes: number(formData, "examDurationMinutes", 20),
      retentionInterval: number(formData, "retentionInterval", 3),
    },
  });
  await writeAudit({ actorId: actor, action: "admin.curriculum.topic.update", entityType: "Topic", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Konu güncellendi.");
}

export async function deleteTopic(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.topic.findUnique({ where: { id }, select: { title: true, status: true } });
  if (!before) back("Konu bulunamadı.", true);
  if (before.status !== "DRAFT") back("Yayınlanmış konu silinemez; yalnızca arşivlenebilir.", true);
  const [sets, notes, mnemonics, chats, questions] = await Promise.all([
    prisma.questionSet.count({ where: { topicId: id } }),
    prisma.note.count({ where: { topicId: id } }),
    prisma.mnemonic.count({ where: { topicId: id } }),
    prisma.chatSession.count({ where: { topicId: id } }),
    prisma.question.count({ where: { outcome: { topicId: id } } }),
  ]);
  if (sets + notes + mnemonics + chats + questions > 0) back("Öğrenci verisi veya içerik bağlı olduğu için konu silinemez.", true);
  await prisma.topic.delete({ where: { id } });
  await writeAudit({ actorId: actor, action: "admin.curriculum.topic.delete", entityType: "Topic", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Konu silindi.");
}

export async function createOutcome(formData: FormData) {
  const actor = await actorId();
  const topicId = text(formData, "topicId");
  const code = text(formData, "code");
  const description = text(formData, "description");
  if (!topicId || !code || !description) back("Kazanım kodu ve açıklaması zorunlu.", true);
  const topic = await prisma.topic.findUnique({ where: { id: topicId }, select: { unitId: true, unit: { select: { subjectId: true } } } });
  if (!topic) back("Konu bulunamadı.", true);
  try {
    const outcome = await prisma.outcome.create({
      data: { topicId, unitId: topic.unitId, subjectId: topic.unit.subjectId, code, description, status: status(formData) },
    });
    await writeAudit({ actorId: actor, action: "admin.curriculum.outcome.create", entityType: "Outcome", entityId: outcome.id, after: { code } });
  } catch {
    back("Kazanım oluşturulamadı; kod zaten kullanılıyor olabilir.", true);
  }
  revalidatePath("/admin/mufredat");
  back("Kazanım eklendi.");
}

export async function updateOutcome(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.outcome.findUnique({ where: { id }, select: { description: true, status: true } });
  if (!before) back("Kazanım bulunamadı.", true);
  await prisma.outcome.update({
    where: { id },
    data: { description: text(formData, "description") || before.description, status: status(formData) },
  });
  await writeAudit({ actorId: actor, action: "admin.curriculum.outcome.update", entityType: "Outcome", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Kazanım güncellendi.");
}

export async function deleteOutcome(formData: FormData) {
  const actor = await actorId();
  const id = text(formData, "id");
  const before = await prisma.outcome.findUnique({ where: { id }, select: { code: true, status: true } });
  if (!before) back("Kazanım bulunamadı.", true);
  if (before.status !== "DRAFT") back("Yayınlanmış kazanım silinemez; yalnızca arşivlenebilir.", true);
  const [questions, masteries, extracted] = await Promise.all([
    prisma.question.count({ where: { outcomeId: id } }),
    prisma.outcomeMastery.count({ where: { outcomeId: id } }),
    prisma.extractedQuestion.count({ where: { outcomeId: id } }),
  ]);
  if (questions + masteries + extracted > 0) back("Soru/öğrenci verisi bağlı olduğu için kazanım silinemez.", true);
  await prisma.outcome.delete({ where: { id } });
  await writeAudit({ actorId: actor, action: "admin.curriculum.outcome.delete", entityType: "Outcome", entityId: id, before });
  revalidatePath("/admin/mufredat");
  back("Kazanım silindi.");
}
