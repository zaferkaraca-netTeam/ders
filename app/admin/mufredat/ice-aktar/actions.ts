"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { parseCurriculumInput, type ImportBundle } from "@/lib/curriculum-import";

export type ImportCounts = {
  subjects: { added: number; updated: number };
  units: { added: number; updated: number };
  topics: { added: number; updated: number };
  outcomes: { added: number; updated: number };
};
export type ImportPreview = { ok: true; counts: ImportCounts } | { ok: false; error: string };

function back(message: string, error = false): never {
  redirect(`/admin/mufredat/ice-aktar?${error ? "hata" : "mesaj"}=${encodeURIComponent(message)}`);
}

function emptyCounts(): ImportCounts {
  return {
    subjects: { added: 0, updated: 0 },
    units: { added: 0, updated: 0 },
    topics: { added: 0, updated: 0 },
    outcomes: { added: 0, updated: 0 },
  };
}

function fields(formData: FormData) {
  return {
    format: String(formData.get("format") || "json") === "csv" ? "csv" as const : "json" as const,
    content: String(formData.get("content") || ""),
    educationSystemId: String(formData.get("educationSystemId") || ""),
  };
}

async function parseAndValidate(formData: FormData): Promise<{ bundle: ImportBundle; systemId: string } | { error: string }> {
  const { format, content, educationSystemId } = fields(formData);
  if (!educationSystemId) return { error: "Eğitim sistemi seçmelisin." };
  const system = await prisma.educationSystem.findUnique({ where: { id: educationSystemId }, select: { id: true } });
  if (!system) return { error: "Seçilen eğitim sistemi bulunamadı." };
  try {
    return { bundle: parseCurriculumInput(format, content), systemId: system.id };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "İçerik ayrıştırılamadı." };
  }
}

async function preview(bundle: ImportBundle, systemId: string): Promise<ImportCounts> {
  const counts = emptyCounts();
  for (const subjectData of bundle.subjects) {
    const level = await prisma.level.findUnique({
      where: { educationSystemId_name: { educationSystemId: systemId, name: subjectData.level } },
      select: { id: true },
    });
    const subject = level
      ? await prisma.subject.findUnique({
          where: { levelId_slug: { levelId: level.id, slug: subjectData.slug } },
          select: { id: true },
        })
      : null;
    if (subject) counts.subjects.updated += 1; else counts.subjects.added += 1;
    if (!subject) {
      counts.units.added += subjectData.units.length;
      counts.topics.added += subjectData.units.reduce((sum, unit) => sum + unit.topics.length, 0);
      counts.outcomes.added += subjectData.units.reduce((sum, unit) => sum + unit.topics.reduce((n, topic) => n + topic.outcomes.length, 0), 0);
      continue;
    }
    for (const unitData of subjectData.units) {
      const unit = await prisma.unit.findFirst({
        where: { subjectId: subject.id, order: unitData.order },
        select: { id: true },
      });
      if (unit) counts.units.updated += 1; else counts.units.added += 1;
      if (!unit) {
        counts.topics.added += unitData.topics.length;
        counts.outcomes.added += unitData.topics.reduce((sum, topic) => sum + topic.outcomes.length, 0);
        continue;
      }
      for (const topicData of unitData.topics) {
        const topic = await prisma.topic.findFirst({
          where: { unitId: unit.id, order: topicData.order },
          select: { id: true },
        });
        if (topic) counts.topics.updated += 1; else counts.topics.added += 1;
        if (!topic) {
          counts.outcomes.added += topicData.outcomes.length;
          continue;
        }
        for (const outcome of topicData.outcomes) {
          const existing = await prisma.outcome.findFirst({
            where: { subjectId: subject.id, unitId: unit.id, code: outcome.code },
            select: { id: true },
          });
          if (existing) counts.outcomes.updated += 1; else counts.outcomes.added += 1;
        }
      }
    }
  }
  return counts;
}

export async function previewCurriculumImport(formData: FormData): Promise<ImportPreview> {
  await requireRole("ADMIN");
  const parsed = await parseAndValidate(formData);
  if ("error" in parsed) return { ok: false, error: parsed.error };
  try {
    return { ok: true, counts: await preview(parsed.bundle, parsed.systemId) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Önizleme alınamadı." };
  }
}

export async function importCurriculumAction(formData: FormData) {
  const { user } = await requireRole("ADMIN");
  const parsed = await parseAndValidate(formData);
  if ("error" in parsed) back(parsed.error, true);
  const { bundle, systemId } = parsed;
  const counts = await preview(bundle, systemId);

  await prisma.$transaction(async (tx) => {
    for (const subjectData of bundle.subjects) {
      const level = await tx.level.upsert({
        where: { educationSystemId_name: { educationSystemId: systemId, name: subjectData.level } },
        update: {},
        create: { educationSystemId: systemId, name: subjectData.level, order: 0, status: "DRAFT" },
      });
      const subject = await tx.subject.upsert({
        where: { levelId_slug: { levelId: level.id, slug: subjectData.slug } },
        update: { name: subjectData.name, description: subjectData.description || null },
        create: { levelId: level.id, slug: subjectData.slug, name: subjectData.name, description: subjectData.description || null, status: "DRAFT" },
      });
      for (const unitData of subjectData.units) {
        const existingUnit = await tx.unit.findFirst({ where: { subjectId: subject.id, order: unitData.order }, select: { id: true } });
        const unit = existingUnit
          ? await tx.unit.update({ where: { id: existingUnit.id }, data: { title: unitData.title } })
          : await tx.unit.create({ data: { subjectId: subject.id, title: unitData.title, order: unitData.order, status: "DRAFT" } });
        for (const topicData of unitData.topics) {
          const existingTopic = await tx.topic.findFirst({ where: { unitId: unit.id, order: topicData.order }, select: { id: true } });
          const topic = existingTopic
            ? await tx.topic.update({ where: { id: existingTopic.id }, data: { title: topicData.title } })
            : await tx.topic.create({ data: { unitId: unit.id, title: topicData.title, order: topicData.order, status: "DRAFT" } });
          for (const outcome of topicData.outcomes) {
            const existing = await tx.outcome.findFirst({ where: { subjectId: subject.id, unitId: unit.id, code: outcome.code }, select: { id: true } });
            if (existing) {
              await tx.outcome.update({ where: { id: existing.id }, data: { topicId: topic.id, description: outcome.description } });
            } else {
              await tx.outcome.create({ data: { topicId: topic.id, unitId: unit.id, subjectId: subject.id, code: outcome.code, description: outcome.description, status: "DRAFT" } });
            }
          }
        }
      }
    }
    await tx.auditLog.create({
      data: { actorId: user.id, action: "admin.curriculum.import", entityType: "Curriculum", after: { systemId, counts } },
    });
  });

  revalidatePath("/admin/mufredat");
  back(`İçe aktarıldı: ders ${counts.subjects.added} yeni/${counts.subjects.updated} güncel, ünite ${counts.units.added}/${counts.units.updated}, konu ${counts.topics.added}/${counts.topics.updated}, kazanım ${counts.outcomes.added}/${counts.outcomes.updated}.`);
}
