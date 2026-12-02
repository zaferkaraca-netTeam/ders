import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };
const MESSAGES: Record<string, string> = {
  onaylandi: "Veli onayı tamamlandı. Öğrenci artık hesabını kullanabilir.",
  reddedildi: "Onay verilmedi. Öğrenci hesabı sınırlı kalacak.",
  "suresi-dolmus": "Bağlantının süresi dolmuş. Yeni bağlantı isteyin.",
  limit: "Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.",
  gecersiz: "Geçersiz istek.",
};

export default async function GuardianResultPage({
  searchParams,
}: {
  searchParams: Promise<{ durum?: string }>;
}) {
  const { durum = "gecersiz" } = await searchParams;
  return (
    <main className="mx-auto max-w-xl p-5 py-10">
      <div className="card p-6 text-center">
        <div className="text-4xl" aria-hidden>✅</div>
        <h1 className="mt-3 text-xl font-black">İşlem tamamlandı</h1>
        <p className="mt-2 text-sm muted">{MESSAGES[durum] || MESSAGES.gecersiz}</p>
      </div>
    </main>
  );
}
