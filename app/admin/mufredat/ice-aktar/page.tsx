import Link from "next/link";
import { CurriculumImportForm } from "@/components/admin/CurriculumImportForm";
import { prisma } from "@/lib/db";

export default async function CurriculumImportPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string; hata?: string }>;
}) {
  const { mesaj, hata } = await searchParams;
  const systems = await prisma.educationSystem.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, name: true } });
  return (
    <div className="space-y-5">
      <div>
        <Link className="text-sm font-bold text-[var(--brand)]" href="/admin/mufredat">← Müfredat</Link>
        <h1 className="mt-1 text-2xl font-black">Toplu içe aktarma</h1>
        <p className="mt-1 text-sm muted">JSON veya CSV yapıştır; önizlemeyi kontrol ettikten sonra içe aktar.</p>
      </div>
      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{mesaj}</p> : null}
      {hata ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{hata}</p> : null}
      <section className="card p-5">
        <CurriculumImportForm systems={systems} />
      </section>
      <section className="card p-5 text-sm muted">
        <h2 className="font-black text-[var(--foreground)]">CSV başlıkları</h2>
        <p className="mt-2 font-mono text-xs">level,subjectSlug,subjectName,unitOrder,unitTitle,topicOrder,topicTitle,outcomeCode,outcomeDescription</p>
        <p className="mt-2">JSON için kök <code>{"{ subjects: [...] }"}</code> veya tek ders nesnesi kullanılabilir.</p>
      </section>
    </div>
  );
}
