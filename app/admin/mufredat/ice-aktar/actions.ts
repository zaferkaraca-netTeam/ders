"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { parseCurriculumInput, summarizeBundle } from "@/lib/curriculum-import";

function back(message: string, error = false): never {
  redirect(`/admin/mufredat/ice-aktar?${error ? "hata" : "mesaj"}=${encodeURIComponent(message)}`);
}

export async function importCurriculumAction(formData: FormData) {
  const { user } = await requireRole("ADMIN");
  const format = String(formData.get("format") || "json") === "csv" ? "csv" : "json";
  const content = String(formData.get("content") || "");

  let bundle;
  try {
    bundle = parseCurriculumInput(format, content);
  } catch (error) {
    back(error instanceof Error ? error.message : "İçerik ayrıştırılamadı.", true);
  }

  const summary = summarizeBundle(bundle);
  await prisma.$transaction(async (tx) => {
    const defaultSystem = await tx.educationSystem.upsert({
      where: { name: "Türkiye – MEB" },
      update: {},
      create: { name: "Türkiye – MEB", countryCode: "TR", language: "tr", order: 0, status: "PUBLISHED" },
    });
    for (const subjectData of bundle.subjects) {
      const level = await tx.level.upsert({
        where: { educationSystemId_name: { educationSystemId: defaultSystem.id, name: subjectData.level } },
        update: {},
        create: { educationSystemId: defaultSystem.id, name: subjectData.level, order: 0, status: "DRAFT" },
      });
      const subject = await tx.subject.upsert({
        where: { levelId_slug: { levelId: level.id, slug: subjectData.slug } },
        update: { name: subjectData.name, description: subjectData.description || null },
        create: {
          levelId: level.id,
          slug: subjectData.slug,
          name: subjectData.name,
          description: subjectData.description || null,
          status: "DRAFT",
        },
      });
      for (const unitData of subjectData.units) {
        const unit = await tx.unit.upsert({
          where: { subjectId_order: { subjectId: subject.id, order: unitData.order } },
          update: { title: unitData.title },
          create: { subjectId: subject.id, title: unitData.title, order: unitData.order, status: "DRAFT" },
        });
        for (const topicData of unitData.topics) {
          const topic = await tx.topic.upsert({
            where: { unitId_order: { unitId: unit.id, order: topicData.order } },
            update: { title: topicData.title },
            create: { unitId: unit.id, title: topicData.title, order: topicData.order, status: "DRAFT" },
          });
          for (const outcomeData of topicData.outcomes) {
            await tx.outcome.upsert({
              where: { code: outcomeData.code },
              update: { topicId: topic.id, description: outcomeData.description },
              create: { topicId: topic.id, code: outcomeData.code, description: outcomeData.description, status: "DRAFT" },
            });
          }
        }
      }
    }
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "admin.curriculum.import",
        entityType: "Curriculum",
        after: { format, ...summary },
      },
    });
  });

  revalidatePath("/admin/mufredat");
  back(`İçe aktarıldı: ${summary.subjects} ders, ${summary.units} ünite, ${summary.topics} konu, ${summary.outcomes} kazanım.`);
}
