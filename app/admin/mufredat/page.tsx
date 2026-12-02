import Link from "next/link";
import type { ContentStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  createOutcome, createSubject, createTopic, createUnit,
  deleteOutcome, deleteSubject, deleteTopic, deleteUnit,
  updateOutcome, updateSubject, updateTopic, updateUnit,
} from "./actions";

const STATUS_LABEL: Record<ContentStatus, string> = {
  DRAFT: "Taslak",
  PUBLISHED: "Yayında",
  ARCHIVED: "Arşiv",
};

function StatusSelect({ value = "DRAFT" }: { value?: ContentStatus }) {
  return (
    <select name="status" defaultValue={value} className="input !w-28 !p-2 text-xs">
      {Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
}

export default async function AdminCurriculumPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string; hata?: string; levelId?: string; subjectId?: string }>;
}) {
  const { mesaj, hata, levelId, subjectId } = await searchParams;
  const levels = await prisma.level.findMany({ orderBy: [{ educationSystem: { name: "asc" } }, { order: "asc" }, { name: "asc" }], include: { educationSystem: true } });
  const subjectSummaries = await prisma.subject.findMany({
    where: levelId ? { levelId } : {},
    orderBy: [{ level: { name: "asc" } }, { name: "asc" }],
    include: { level: { include: { educationSystem: true } }, _count: { select: { units: true } } },
  });
  const subjects = await prisma.subject.findMany({
    where: { id: subjectId || "__none__" },
    orderBy: [{ level: { name: "asc" } }, { name: "asc" }],
    include: {
      level: { include: { educationSystem: true } },
      units: {
        orderBy: { order: "asc" },
        include: {
          outcomes: { orderBy: { code: "asc" } },
          topics: {
            orderBy: { order: "asc" },
            include: { outcomes: { orderBy: { code: "asc" } } },
          },
        },
      },
    },
  });

  const groupedSubjects = new Map<string, { level: (typeof subjectSummaries)[number]["level"]; subjects: typeof subjectSummaries }>();
  for (const subject of subjectSummaries) {
    const group = groupedSubjects.get(subject.level.id);
    if (group) group.subjects.push(subject);
    else groupedSubjects.set(subject.level.id, { level: subject.level, subjects: [subject] });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Müfredat</h1>
          <p className="mt-1 text-sm muted">Seviye → Ders → Ünite → Konu → Kazanım. Öğrenci yalnızca yayında içeriği görür.</p>
        </div>
        <div className="flex gap-2">
          <Link className="btn btn-ghost" href="/admin/mufredat/ice-aktar">JSON / CSV içe aktar</Link>
          <Link className="btn btn-ghost" href="/admin/mufredat/toplu-yayin">Toplu yayın</Link>
        </div>
      </div>

      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{mesaj}</p> : null}
      {hata ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{hata}</p> : null}
      {subjects[0] ? <p className="rounded-xl bg-indigo-50 px-3 py-2 text-sm text-indigo-900">Seçili ders: <strong>{subjects[0].name}</strong> — ayrıntılar sayfanın altındaki “Ders detayı” bölümünde.</p> : null}

      <section className="card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-black">Dersler</h2>
            <p className="mt-1 text-xs muted">Listeden bir ders seçin; ünite ve kazanımları yalnızca seçili ders için yüklenir.</p>
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <select name="levelId" defaultValue={levelId || ""} className="input !w-80 !p-2 text-sm">
              <option value="">Tüm seviyeler</option>
              {levels.map((level) => <option key={level.id} value={level.id}>{level.educationSystem.name} — {level.name}</option>)}
            </select>
            <button className="btn btn-ghost !px-3 !py-2 text-xs" type="submit">Filtrele</button>
          </form>
        </div>
        <div className="mt-3 space-y-2">
          {[...groupedSubjects.values()].map((group) => (
            <details key={group.level.id} className="rounded-xl border border-[var(--line)]">
              <summary className="cursor-pointer bg-slate-50 px-3 py-2 text-sm font-bold">
                {group.level.educationSystem.name} — {group.level.name}
                <span className="ml-2 text-xs font-normal muted">{group.subjects.length} ders</span>
              </summary>
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white text-left">
                    <tr><th className="p-2">Ders</th><th className="p-2">Ünite</th><th className="p-2">Durum</th><th className="p-2" /></tr>
                  </thead>
                  <tbody>
                    {group.subjects.map((subject) => (
                      <tr key={subject.id} className="border-t border-[var(--line)]">
                        <td className="p-2 font-bold">{subject.name}</td>
                        <td className="p-2">{subject._count.units}</td>
                        <td className="p-2">{STATUS_LABEL[subject.status]}</td>
                        <td className="p-2 text-right"><a className="text-xs font-bold text-[var(--brand)]" href={`/admin/mufredat?subjectId=${subject.id}${levelId ? `&levelId=${levelId}` : ""}#ders-detay`}>Yönet →</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
          {subjectSummaries.length === 0 ? <p className="p-3 text-sm muted">Ders yok.</p> : null}
        </div>
      </section>

      {subjects.length === 0 ? <p className="card p-5 text-sm muted">Düzenlemek için yukarıdaki listeden bir ders seçin.</p> : null}

      <section className="card p-5">
        <h2 className="font-black">Yeni ders ekle</h2>
        <form action={createSubject} className="mt-3 grid gap-2 md:grid-cols-6">
          <select name="levelId" className="input" required defaultValue="">
            <option value="" disabled>Seviye seç</option>
            {levels.map((level) => <option key={level.id} value={level.id}>{level.educationSystem.name} — {level.name}</option>)}
          </select>
          <input name="name" className="input" placeholder="Ders adı" required />
          <input name="slug" className="input" placeholder="slug (opsiyonel)" />
          <input name="description" className="input" placeholder="Açıklama (opsiyonel)" />
          <StatusSelect />
          <button className="btn" type="submit">Ekle</button>
        </form>
      </section>

      {subjects.map((subject) => (
        <details key={subject.id} id="ders-detay" open className="card scroll-mt-24 p-5">
          <summary className="cursor-pointer">
            <span className="text-lg font-black">{subject.name}</span>
            <span className="ml-2 text-sm muted">{subject.level.educationSystem.name} · {subject.level.name} · {STATUS_LABEL[subject.status]} · {subject.units.length} ünite</span>
          </summary>

          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
              <form action={updateSubject} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={subject.id} />
                <select name="levelId" defaultValue={subject.levelId} className="input !w-36 !p-2 text-sm">
                  {levels.map((level) => <option key={level.id} value={level.id}>{level.educationSystem.name} — {level.name}</option>)}
                </select>
                <input name="name" defaultValue={subject.name} className="input !w-40 !p-2 text-sm" />
                <input name="description" defaultValue={subject.description || ""} className="input !w-56 !p-2 text-sm" placeholder="Açıklama" />
                <StatusSelect value={subject.status} />
                <button className="btn !px-3 !py-2 text-xs" type="submit">Güncelle</button>
              </form>
              {subject.status === "DRAFT" ? <form action={deleteSubject}>
                <input type="hidden" name="id" value={subject.id} />
                <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50" type="submit">Dersi sil</button>
              </form> : null}
            </div>

            {subject.units.map((unit) => (
              <details key={unit.id} className="rounded-xl border border-[var(--line)] p-3">
                <summary className="cursor-pointer font-bold">
                  Ünite {unit.order}: {unit.title} <span className="ml-1 text-xs font-normal muted">{STATUS_LABEL[unit.status]}</span>
                </summary>

                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={updateUnit} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={unit.id} />
                      <input name="title" defaultValue={unit.title} className="input !w-52 !p-2 text-sm" />
                      <input name="order" type="number" defaultValue={unit.order} className="input !w-20 !p-2 text-sm" />
                      <StatusSelect value={unit.status} />
                      <button className="btn btn-ghost !px-3 !py-2 text-xs" type="submit">Güncelle</button>
                    </form>
                    {unit.status === "DRAFT" ? <form action={deleteUnit}>
                      <input type="hidden" name="id" value={unit.id} />
                      <button className="text-xs font-bold text-red-700" type="submit">Sil</button>
                    </form> : null}
                  </div>

                  <form action={createUnit} className="flex flex-wrap gap-2 rounded-lg bg-slate-50 p-2">
                    <input type="hidden" name="subjectId" value={subject.id} />
                    <input name="title" className="input !w-52 !p-2 text-sm" placeholder="Yeni ünite" required />
                    <input name="order" type="number" className="input !w-20 !p-2 text-sm" placeholder="Sıra" required />
                    <StatusSelect />
                    <button className="btn !px-3 !py-2 text-xs" type="submit">Ünite ekle</button>
                  </form>

                  {unit.outcomes.length > 0 ? (
                    <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-3">
                      <p className="mb-2 text-xs font-black text-[var(--brand)]">Ünite kazanımları ({unit.outcomes.length})</p>
                      <div className="space-y-2">
                        {unit.outcomes.map((outcome) => (
                          <div key={outcome.id} className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-mono text-xs font-bold text-[var(--brand)]">{outcome.code}</span>
                            <form action={updateOutcome} className="flex flex-1 flex-wrap items-center gap-2">
                              <input type="hidden" name="id" value={outcome.id} />
                              <input name="description" defaultValue={outcome.description} className="input min-w-64 flex-1 !p-2 text-sm" />
                              <StatusSelect value={outcome.status} />
                              <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Kaydet</button>
                            </form>
                            {outcome.status === "DRAFT" ? <form action={deleteOutcome}><input type="hidden" name="id" value={outcome.id} /><button className="text-xs font-bold text-red-700" type="submit">Sil</button></form> : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {unit.topics.map((topic) => (
                    <details key={topic.id} className="rounded-lg bg-white p-3 ring-1 ring-[var(--line)]">
                      <summary className="cursor-pointer text-sm font-bold">
                        Konu {topic.order}: {topic.title} <span className="ml-1 text-xs font-normal muted">{STATUS_LABEL[topic.status]} · {topic.outcomes.length} kazanım</span>
                      </summary>

                      <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap items-end gap-2">
                          <form action={updateTopic} className="flex flex-wrap items-end gap-2">
                            <input type="hidden" name="id" value={topic.id} />
                            <input name="title" defaultValue={topic.title} className="input !w-48 !p-2 text-sm" />
                            <input name="order" type="number" defaultValue={topic.order} className="input !w-16 !p-2 text-sm" />
                            <input name="examQuestionCount" type="number" defaultValue={topic.examQuestionCount} className="input !w-20 !p-2 text-sm" title="Sınav soru sayısı" />
                            <input name="examDurationMinutes" type="number" defaultValue={topic.examDurationMinutes} className="input !w-20 !p-2 text-sm" title="Sınav süresi (dk)" />
                            <input name="retentionInterval" type="number" defaultValue={topic.retentionInterval} className="input !w-20 !p-2 text-sm" title="Hatırlama aralığı" />
                            <StatusSelect value={topic.status} />
                            <button className="btn btn-ghost !px-3 !py-2 text-xs" type="submit">Güncelle</button>
                          </form>
                          {topic.status === "DRAFT" ? <form action={deleteTopic}>
                            <input type="hidden" name="id" value={topic.id} />
                            <button className="text-xs font-bold text-red-700" type="submit">Sil</button>
                          </form> : null}
                        </div>

                        <form action={createTopic} className="flex flex-wrap gap-2 rounded-lg bg-slate-50 p-2">
                          <input type="hidden" name="unitId" value={unit.id} />
                          <input name="title" className="input !w-48 !p-2 text-sm" placeholder="Yeni konu" required />
                          <input name="order" type="number" className="input !w-16 !p-2 text-sm" placeholder="Sıra" required />
                          <input name="examQuestionCount" type="number" defaultValue={10} className="input !w-20 !p-2 text-sm" title="Soru sayısı" />
                          <input name="examDurationMinutes" type="number" defaultValue={20} className="input !w-20 !p-2 text-sm" title="Süre" />
                          <input name="retentionInterval" type="number" defaultValue={3} className="input !w-20 !p-2 text-sm" title="Hatırlama" />
                          <StatusSelect />
                          <button className="btn !px-3 !py-2 text-xs" type="submit">Konu ekle</button>
                        </form>

                        <div className="space-y-2">
                          {topic.outcomes.map((outcome) => (
                            <div key={outcome.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm">
                              <span className="font-mono text-xs font-bold text-[var(--brand)]">{outcome.code}</span>
                              <form action={updateOutcome} className="flex flex-1 flex-wrap items-center gap-2">
                                <input type="hidden" name="id" value={outcome.id} />
                                <input name="description" defaultValue={outcome.description} className="input min-w-64 flex-1 !p-2 text-sm" />
                                <StatusSelect value={outcome.status} />
                                <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Kaydet</button>
                              </form>
                              {outcome.status === "DRAFT" ? <form action={deleteOutcome}>
                                <input type="hidden" name="id" value={outcome.id} />
                                <button className="text-xs font-bold text-red-700" type="submit">Sil</button>
                              </form> : null}
                            </div>
                          ))}
                          <form action={createOutcome} className="flex flex-wrap gap-2">
                            <input type="hidden" name="topicId" value={topic.id} />
                            <input name="code" className="input !w-36 !p-2 text-sm" placeholder="Kazanım kodu" required />
                            <input name="description" className="input min-w-64 flex-1 !p-2 text-sm" placeholder="Kazanım açıklaması" required />
                            <StatusSelect />
                            <button className="btn !px-3 !py-2 text-xs" type="submit">Kazanım ekle</button>
                          </form>
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </details>
      ))}
      {subjects.length === 0 ? null : null}
    </div>
  );
}
