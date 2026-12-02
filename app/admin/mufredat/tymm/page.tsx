import Link from "next/link";
import { prisma } from "@/lib/db";
import { startTymmImport } from "./actions";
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
  const jobs = await prisma.tymmSyncJob.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  const running = jobs.some((job) => job.status === "PENDING" || job.status === "RUNNING");

  return (
    <div className="space-y-5">
      {running ? <meta httpEquiv="refresh" content="5" /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link className="text-sm font-bold text-[var(--brand)]" href="/admin/mufredat">← Müfredat</Link>
          <h1 className="mt-1 text-2xl font-black">MEB Katalog Eşitleme</h1>
          <p className="mt-1 text-sm muted">
            TYMM verisini içe aktarır. Tüm içerik taslak olarak gelir; yayın ayrı bir adımdır.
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
              <th className="p-2">Mesaj</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id} className="border-b border-[var(--line)] align-top">
                <td className="p-2">{job.createdAt.toLocaleString("tr-TR")}</td>
                <td className="p-2 font-bold">{STATUS[job.status] || job.status}</td>
                <td className="p-2">{job.processed} / {job.total}</td>
                <td className="max-w-xl p-2 text-xs whitespace-pre-wrap">{job.message || "—"}</td>
              </tr>
            ))}
            {jobs.length === 0 ? <tr><td className="p-2 muted" colSpan={4}>Henüz iş yok.</td></tr> : null}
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
