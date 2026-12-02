import { prisma } from "@/lib/db";
import { createLevel, deleteLevel, updateLevel } from "./actions";

const STATUS_LABEL: Record<string, string> = { DRAFT: "Taslak", PUBLISHED: "Yayında", ARCHIVED: "Arşiv" };

export default async function AdminLevelsPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string; hata?: string }>;
}) {
  const { mesaj, hata } = await searchParams;
  const [levels, systems] = await Promise.all([
    prisma.level.findMany({
      orderBy: [{ educationSystem: { name: "asc" } }, { order: "asc" }, { name: "asc" }],
      include: { educationSystem: true, _count: { select: { subjects: true, profiles: true, classrooms: true } } },
    }),
    prisma.educationSystem.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Seviyeler</h1>
        <p className="mt-1 text-sm muted">Sınıf/sınav seviyeleri. Öğrenci karşılamada yalnızca yayında dersi olan seviyeleri görür.</p>
      </div>
      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{mesaj}</p> : null}
      {hata ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{hata}</p> : null}

      <section className="card p-5">
        <h2 className="font-black">Yeni seviye</h2>
        <form action={createLevel} className="mt-3 flex flex-wrap items-end gap-2">
          <select name="educationSystemId" className="input !w-52" required defaultValue="">
            <option value="" disabled>Eğitim sistemi</option>
            {systems.map((system) => <option key={system.id} value={system.id}>{system.name}</option>)}
          </select>
          <input name="name" className="input !w-40" placeholder="Örn. 5. sınıf" required />
          <input name="order" type="number" defaultValue={0} className="input !w-24" />
          <select name="status" className="input !w-32" defaultValue="DRAFT">
            {Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <button className="btn" type="submit">Ekle</button>
        </form>
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase muted"><tr><th className="p-3">Seviye</th><th className="p-3">Sıra</th><th className="p-3">Durum</th><th className="p-3">Ders / Öğrenci / Sınıf</th><th className="p-3">İşlem</th></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {levels.map((level) => (
              <tr key={level.id}>
                <td className="p-3">
                  <form action={updateLevel} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={level.id} />
                    <select name="educationSystemId" defaultValue={level.educationSystemId} className="input !w-40 !p-2">
                      {systems.map((system) => <option key={system.id} value={system.id}>{system.name}</option>)}
                    </select>
                    <input name="name" defaultValue={level.name} className="input !w-32 !p-2" />
                    <input name="order" type="number" defaultValue={level.order} className="input !w-20 !p-2" />
                    <select name="status" defaultValue={level.status} className="input !w-28 !p-2">
                      {Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <button className="btn btn-ghost !px-3 !py-2 text-xs" type="submit">Kaydet</button>
                  </form>
                </td>
                <td className="p-3">{level.order}</td>
                <td className="p-3">{STATUS_LABEL[level.status]}</td>
                <td className="p-3">{level._count.subjects} / {level._count.profiles} / {level._count.classrooms}</td>
                <td className="p-3">
                  <form action={deleteLevel}>
                    <input type="hidden" name="id" value={level.id} />
                    <button className="text-xs font-bold text-red-700" type="submit">Sil</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {levels.length === 0 ? <p className="p-4 text-sm muted">Henüz seviye yok.</p> : null}
      </section>
    </div>
  );
}
