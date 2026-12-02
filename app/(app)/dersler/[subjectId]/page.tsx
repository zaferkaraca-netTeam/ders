import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStudentProfile } from "@/lib/student";
import { publishedSubjectWhere, publishedUnitWhere, publishedTopicWhere, publishedOutcomeWhere } from "@/lib/curriculum";

export default async function SubjectPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = await params;
  const { profile } = await requireStudentProfile();

  const selection = await prisma.studentSubject.findUnique({
    where: { profileId_subjectId: { profileId: profile.id, subjectId } },
  });
  if (!selection) notFound();

  const subject = await prisma.subject.findFirst({
    where: publishedSubjectWhere({ id: subjectId }),
    include: {
      level: true,
      units: {
        where: publishedUnitWhere(),
        orderBy: { order: "asc" },
        include: {
          outcomes: { where: publishedOutcomeWhere(), orderBy: { code: "asc" } },
          topics: {
            where: publishedTopicWhere(),
            orderBy: { order: "asc" },
            include: {
              outcomes: { where: publishedOutcomeWhere(), orderBy: { code: "asc" } },
              outcomeTopics: { include: { outcome: true } },
            },
          },
        },
      },
    },
  });
  if (!subject) notFound();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link className="text-sm font-bold text-[var(--brand)]" href="/dersler">← Dersler</Link>
          <h1 className="mt-1 text-2xl font-black">{subject.name}</h1>
          <p className="text-sm muted">{subject.level.name} · MEB kazanımları</p>
        </div>
        <span className="text-4xl" aria-hidden>📘</span>
      </div>

      {subject.units.map((unit) => (
        <section key={unit.id} className="card p-5">
          <h2 className="text-lg font-black">{unit.order}. {unit.title}</h2>
          <div className="mt-4 space-y-3">
            {unit.topics.map((topic) => {
              const mapped = topic.outcomeTopics.map((link) => link.outcome).filter((outcome) => outcome.status === "PUBLISHED");
              const direct = topic.outcomes;
              const outcomes = [...direct, ...mapped].filter((outcome, index, all) => all.findIndex((item) => item.id === outcome.id) === index);
              const shown = outcomes.length > 0 ? outcomes : unit.outcomes;
              const isFallback = outcomes.length === 0;
              return (
                <details key={topic.id} className="rounded-xl border border-[var(--line)] p-3">
                  <summary className="cursor-pointer font-bold">
                    {unit.order}.{topic.order} {topic.title}
                    <span className="ml-2 text-xs font-normal muted">{shown.length} kazanım{isFallback ? " · ünite" : ""}</span>
                  </summary>
                  <ul className="mt-3 space-y-2">
                    {shown.map((outcome) => (
                      <li key={outcome.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                        <span className="font-mono text-xs font-bold text-[var(--brand)]">{outcome.code}</span>
                        <span className="ml-2">{outcome.description}</span>
                      </li>
                    ))}
                  </ul>
                  {isFallback ? <p className="mt-2 text-xs muted">Bu konu için özel eşleşme yok; ünitenin tüm kazanımları gösteriliyor.</p> : null}
                </details>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
