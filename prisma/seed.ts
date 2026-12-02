import { PrismaClient } from "@prisma/client";
import curriculum from "./data/curriculum/grade5-matematik.json";

const prisma = new PrismaClient();

async function main() {
  const subject = await prisma.subject.upsert({
    where: { grade_slug: { grade: curriculum.grade, slug: curriculum.slug } },
    update: {
      name: curriculum.name,
      description: curriculum.description,
      isActive: true,
    },
    create: {
      grade: curriculum.grade,
      slug: curriculum.slug,
      name: curriculum.name,
      description: curriculum.description,
      isActive: true,
    },
  });

  for (const unitData of curriculum.units) {
    const unit = await prisma.unit.upsert({
      where: {
        subjectId_order: { subjectId: subject.id, order: unitData.order },
      },
      update: { title: unitData.title },
      create: {
        subjectId: subject.id,
        title: unitData.title,
        order: unitData.order,
      },
    });

    for (const topicData of unitData.topics) {
      const topic = await prisma.topic.upsert({
        where: {
          unitId_order: { unitId: unit.id, order: topicData.order },
        },
        update: { title: topicData.title },
        create: {
          unitId: unit.id,
          title: topicData.title,
          order: topicData.order,
        },
      });

      for (const outcome of topicData.outcomes) {
        await prisma.outcome.upsert({
          where: { code: outcome.code },
          update: {
            topicId: topic.id,
            description: outcome.description,
          },
          create: {
            topicId: topic.id,
            code: outcome.code,
            description: outcome.description,
          },
        });
      }
    }
  }

  console.log(
    `Seed tamam: ${curriculum.grade}. sınıf ${curriculum.name} — ` +
      `${curriculum.units.length} ünite, ` +
      `${curriculum.units.reduce((sum, unit) => sum + unit.topics.length, 0)} konu.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
