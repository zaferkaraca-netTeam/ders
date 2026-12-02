import Link from "next/link";
import { prisma } from "@/lib/db";
import { applyTymmChanges, startTymmImport } from "./actions";
import { TymmImportButton } from "@/components/admin/TymmImportButton";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  PENDING: "Bekliyor",
  RUNNING: "Çalışıyor",
  DONE: "Tamamlandı",
  FAILED: "Hatalı",
};

export default async function TymmPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string }>;
}) {
  const { mesaj } = await searchParams;
  await prisma.$executeRaw`UPDATE "TymmSyncJob" SET status = 'FAILED', "finishedAt" = NOW(), message = '30 dakika güncellenmediği için durduruldu.' WHERE status IN ('PENDING', 'RUNNING') AND "updatedAt" < NOW() - INTERVAL '30 minutes'`;
  const jobs = await prisma.tymmSyncJob.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  const running = jobs.some((job) => job.status === "PENDING" || job.status === "RUNNING");
  const changeRows = jobs.length
    ? await prisma.tymmChange.groupBy({ by: ["jobId", "changeType"], where: { jobId: { in: jobs.map((job) => job.id) }, appliedAt: null }, _count: { _all: true } })
    : [];
  const changeMap = new Map<string, Record<string, number>>();
  for (const row of changeRows) {
    const item = changeMap.get(row.jobId) || {};
    item[row.changeType] = row._count._all;
    changeMap.set(row.jobId, item);
  }

  return (
    <div className="space-y-5">
      {running ? <meta httpEquiv="refresh" content="5" /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link className="text-sm font-bold text-[var(--brand)]" href="/admin/mufredat">← Müfredat</Link>
          <h1 className="mt-1 text-2xl font-black">MEB Katalog Eşitleme</h1>
          <p className="mt-1 text-sm muted">
            Yeniden içe aktarma doğrudan yazmaz; yeni/değişen/kaldırılan kayıtları gösterir. Onay verince uygular.
          </p>
        </div>
        <form action={startTymmImport}>
          <TymmImportButton />
        </form>
      </div>

      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{mesaj}</p> : null}

      <section className="card overflow-x-auto p-5">
        <h2 className="font-black">İçe aktarma işleri</h2>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--line)] text-left">
              <th className="p-2">Tarih</th>
              <th className="p-2">Durum</th>
              <th className="p-2">İlerleme</th>
              <th className="p-2">Değişiklik</th>
              <th className="p-2">Mesaj</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id} className="border-b border-[var(--line)] align-top">
                <td className="p-2">{job.createdAt.toLocaleString("tr-TR")}</td>
                <td className="p-2 font-bold">{STATUS[job.status] || job.status}</td>
                <td className="p-2">{job.processed} / {job.total}</td>
                <td className="p-2 text-xs">
                  {(() => { const item = changeMap.get(job.id); return item ? `Yeni ${item.NEW || 0} · Değişen ${item.UPDATED || 0} · Kaldırılan ${item.REMOVED || 0}` : "—"; })()}
                </td>
                <td className="max-w-xl p-2 text-xs whitespace-pre-wrap">{job.message || "—"}</td>
                <td className="p-2">
                  {changeMap.has(job.id) ? (
                    <form action={applyTymmChanges}>
                      <input type="hidden" name="jobId" value={job.id} />
                      <button className="btn !px-2 !py-1 text-xs" type="submit">Onayla ve uygula</button>
                    </form>
                  ) : null}
                </td>
              </tr>
            ))}
            {jobs.length === 0 ? <tr><td className="p-2 muted" colSpan={6}>Henüz iş yok.</td></tr> : null}
          </tbody>
        </table>
      </section>

      <section className="card p-5 text-sm">
        <h2 className="font-black">Notlar</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 muted">
          <li>Veri kaynağı: <code>data/tymm</code> (tam tarama tamamlanmış olmalı).</li>
          <li>İçe aktarma idempotenttir; aynı dosyalar tekrar çalıştırılabilir.</li>
          <li>Kazanımlar üniteye bağlanır; konu eşleşmesi yoksa öğrenci ünite kazanımlarını görür.</li>
          <li>İşlem tamamlandıktan sonra Müfredat ekranından kontrol edip toplu yayınlayın.</li>
        </ul>
      </section>
    </div>
  );
}
