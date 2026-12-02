import { prisma } from "@/lib/db";
import { createEducationSystem, deleteEducationSystem, updateEducationSystem } from "./actions";

const STATUS_LABEL: Record<string, string> = { DRAFT: "Taslak", PUBLISHED: "Yayında", ARCHIVED: "Arşiv" };

export default async function EducationSystemsPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string; hata?: string }>;
}) {
  const { mesaj, hata } = await searchParams;
  const systems = await prisma.educationSystem.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    include: { _count: { select: { levels: true, profiles: true } } },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Eğitim sistemleri</h1>
        <p className="mt-1 text-sm muted">MEB, LGS Hazırlık, KKTC, Gymnasium gibi en üst müfredat katmanı.</p>
      </div>
      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{mesaj}</p> : null}
      {hata ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{hata}</p> : null}

      <section className="card p-5">
        <h2 className="font-black">Yeni eğitim sistemi</h2>
        <form action={createEducationSystem} className="mt-3 flex flex-wrap items-end gap-2">
          <input name="name" className="input !w-56" placeholder="Örn. Türkiye – MEB" required />
          <input name="countryCode" className="input !w-20" placeholder="TR" />
          <input name="language" className="input !w-20" placeholder="tr" />
          <input name="order" type="number" defaultValue={0} className="input !w-20" />
          <select name="status" defaultValue="DRAFT" className="input !w-28">{Object.entries(STATUS_LABEL).map(([k,l]) => <option key={k} value={k}>{l}</option>)}</select>
          <button className="btn" type="submit">Ekle</button>
        </form>
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase muted"><tr><th className="p-3">Sistem</th><th className="p-3">Ülke/Dil</th><th className="p-3">Durum</th><th className="p-3">Seviye / Öğrenci</th><th className="p-3">İşlem</th></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {systems.map((system) => (
              <tr key={system.id}>
                <td className="p-3">
                  <form action={updateEducationSystem} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={system.id} />
                    <input name="name" defaultValue={system.name} className="input !w-56 !p-2" />
                    <input name="countryCode" defaultValue={system.countryCode} className="input !w-16 !p-2" />
                    <input name="language" defaultValue={system.language} className="input !w-16 !p-2" />
                    <input name="order" type="number" defaultValue={system.order} className="input !w-16 !p-2" />
                    <select name="status" defaultValue={system.status} className="input !w-28 !p-2">{Object.entries(STATUS_LABEL).map(([k,l]) => <option key={k} value={k}>{l}</option>)}</select>
                    <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Kaydet</button>
                  </form>
                </td>
                <td className="p-3">{system.countryCode} / {system.language}</td>
                <td className="p-3">{STATUS_LABEL[system.status]}</td>
                <td className="p-3">{system._count.levels} / {system._count.profiles}</td>
                <td className="p-3">
                  <form action={deleteEducationSystem}><input type="hidden" name="id" value={system.id} /><button className="text-xs font-bold text-red-700" type="submit">Sil</button></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {systems.length === 0 ? <p className="p-4 text-sm muted">Henüz eğitim sistemi yok.</p> : null}
      </section>
    </div>
  );
}
