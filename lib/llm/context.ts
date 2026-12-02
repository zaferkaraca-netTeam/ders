import { prisma } from "@/lib/db";

function languageFor(name: string, slug: string): string {
  const value = `${name} ${slug}`.toLocaleLowerCase("tr-TR");
  if (value.includes("ingilizce") || value.includes("english")) return "en";
  if (value.includes("almanca") || value.includes("deutsch")) return "de";
  if (value.includes("fransizca") || value.includes("français")) return "fr";
  if (value.includes("arapca")) return "ar";
  return "tr";
}

export async function getTopicContext(topicId: string) {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    include: {
      outcomes: { include: { components: { orderBy: { order: "asc" } } } },
      outcomeTopics: { include: { outcome: { include: { components: { orderBy: { order: "asc" } } } } } },
      unit: {
        include: {
          outcomes: { include: { components: { orderBy: { order: "asc" } } } },
          subject: { include: { level: { include: { educationSystem: true } } } },
        },
      },
    },
  });
  if (!topic) throw new Error("TOPIC_NOT_FOUND");
  const unit = topic.unit;
  const subject = unit.subject;
  const linked = topic.outcomes.length > 0 ? topic.outcomes : topic.outcomeTopics.map((item) => item.outcome);
  const outcomes = linked.length > 0 ? linked : unit.outcomes;
  return {
    educationSystem: subject.level.educationSystem.name,
    level: subject.level.name,
    subject: subject.name,
    subjectSlug: subject.slug,
    unit: unit.title,
    lessonHours: unit.lessonHours,
    topic: topic.title,
    language: languageFor(subject.name, subject.slug),
    keyConcepts: unit.keyConcepts,
    generalizations: unit.generalizations,
    outcomes: outcomes.map((outcome) => ({
      id: outcome.id,
      code: outcome.code,
      description: outcome.description,
      note: outcome.note,
      components: outcome.components.map((component) => ({ id: component.id, letter: component.letter, description: component.description })),
    })),
  };
}
