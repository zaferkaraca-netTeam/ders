import Link from "next/link";
import { prisma } from "@/lib/db";
import { applyBulkPublish, previewBulkPublish } from "./actions";

export const dynamic = "force-dynamic";

export default async function BulkPublishPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; status?: string; subjectIds?: string | string[]; mesaj?: string; hata?: string }>;
}) {
  const params = await searchParams;
  const previewIds = params.preview ? (Array.isArray(params.subjectIds) ? params.subjectIds : params.subjectIds ? [params.subjectIds] : []) : [];
  const status = params.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT";

  if (params.preview && previewIds.length > 0) {
    const [subjects, units, topics, outcomes] = await Promise.all([
      prisma.subject.count({ where: { id: { in: previewIds } } }),
      prisma.unit.count({ where: { subjectId: { in: previewIds } } }),
      prisma.topic.count({ where: { unit: { subjectId: { in: previewIds } } } }),
      prisma.outcome.count({ where: { subjectId: { in: previewIds } } }),
    ]);
    return (
      <div className="space-y-5">
        <Link className="text-sm font-bold text-[var(--brand)]" href="/admin/mufredat/toplu-yayin">← Seçime dön</Link>
        <section className="card p-5">
          <h1 className="text-2xl font-black">Toplu yayın onayı</h1>
          <p className="mt-2 text-sm muted">Bu işlem aşağıdaki kayıtların durumunu <strong>{status === "PUBLISHED" ? "Yayında" : "Taslak"}</strong> yapacak.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3"><b className="text-xl">{subjects}</b><br />ders</div>
            <div className="rounded-xl bg-slate-50 p-3"><b className="text-xl">{units}</b><br />ünite</div>
            <div className="rounded-xl bg-slate-50 p-3"><b className="text-xl">{topics}</b><br />konu</div>
            <div className="rounded-xl bg-slate-50 p-3"><b className="text-xl">{outcomes}</b><br />kazanım</div>
          </div>
          <form action={applyBulkPublish} className="mt-4 flex flex-wrap items-center gap-2">
            <input type="hidden" name="status" value={status} />
            {previewIds.map((id) => <input key={id} type="hidden" name="subjectIds" value={id} />)}
            <button className="btn" type="submit">Onayla ve uygula</button>
            <Link className="btn btn-ghost" href="/admin/mufredat/toplu-yayin">Vazgeç</Link>
          </form>
        </section>
      </div>
    );
  }

  const [systems, levels, subjects] = await Promise.all([
    prisma.educationSystem.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.level.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], include: { educationSystem: true } }),
    prisma.subject.findMany({ orderBy: [{ level: { name: "asc" } }, { name: "asc" }], include: { level: { include: { educationSystem: true } } } }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <Link className="text-sm font-bold text-[var(--brand)]" href="/admin/mufredat">← Müfredat</Link>
        <h1 className="mt-1 text-2xl font-black">Toplu yayın / taslak</h1>
        <p className="mt-1 text-sm muted">Kademe, sınıf veya ders seç. Önce etkilenecek kayıt sayısı gösterilir.</p>
      </div>
      {params.mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{params.mesaj}</p> : null}
      {params.hata ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{params.hata}</p> : null}
      <form action={previewBulkPublish} className="space-y-4">
        <section className="card p-5">
          <h2 className="font-black">Kademe</h2>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {systems.map((system) => <label key={system.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="educationSystemIds" value={system.id} /> {system.name}</label>)}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-black">Sınıf</h2>
          <div className="mt-2 grid max-h-64 gap-2 overflow-auto md:grid-cols-3">
            {levels.map((level) => <label key={level.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="levelIds" value={level.id} /> {level.educationSystem.name} — {level.name}</label>)}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-black">Ders</h2>
          <div className="mt-2 grid max-h-64 gap-2 overflow-auto md:grid-cols-2">
            {subjects.map((subject) => <label key={subject.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="subjectIds" value={subject.id} /> {subject.name} <span className="text-xs muted">({subject.level.name})</span></label>)}
          </div>
        </section>
        <div className="flex flex-wrap items-center gap-2">
          <select name="status" className="input !w-56" defaultValue="PUBLISHED">
            <option value="PUBLISHED">Yayına al</option>
            <option value="DRAFT">Taslağa çek</option>
          </select>
          <button className="btn" type="submit">Önizle</button>
        </div>
      </form>
    </div>
  );
}
