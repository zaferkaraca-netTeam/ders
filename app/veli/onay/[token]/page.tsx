import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/tokens";
import { answerGuardianConsent } from "../actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function GuardianConsentPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const guardian = await prisma.guardian.findUnique({
    where: { consentTokenHash: hashToken(token) },
    include: { student: { include: { user: { select: { name: true } } } } },
  });

  if (!guardian || !guardian.consentTokenExpiresAt || guardian.consentTokenExpiresAt < new Date()) {
    return (
      <main className="mx-auto max-w-xl p-5 py-10">
        <div className="card p-6 text-center">
          <div className="text-4xl" aria-hidden>⌛</div>
          <h1 className="mt-3 text-xl font-black">Bağlantı geçersiz veya süresi dolmuş</h1>
          <p className="mt-2 text-sm muted">Öğrenciden yeni bir veli onay bağlantısı istemesini söyleyebilirsin.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl p-5 py-10">
      <div className="card p-6">
        <p className="text-sm font-bold text-[var(--brand)]">Veli onayı</p>
        <h1 className="mt-1 text-2xl font-black">{guardian.student.user.name || "Öğrenci"} için onay</h1>
        <p className="mt-2 text-sm muted">Sevgili {guardian.fullName}, öğrencinin Sınıf Arkadaşım hesabını kullanabilmesi için KVKK metnini okuyup karar vermen gerekiyor.</p>

        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6">
          <p><b>KVKK aydınlatma özeti:</b> Öğrencinin adı, sınıf seviyesi, ders seçimleri, çalışma etkinlikleri ve öğrenme performansı; eğitim hizmetinin sunulması, veli raporlarının hazırlanması ve güvenli kullanım için işlenir. Veriler üçüncü kişilerle pazarlama amacıyla paylaşılmaz. Öğrenci sohbetleri öğretmenle paylaşılmaz; öğretmen yalnızca akademik özeti görebilir.</p>
        </div>

        <form action={answerGuardianConsent} className="mt-5 flex flex-wrap gap-3">
          <input type="hidden" name="token" value={token} />
          <button className="btn" type="submit" name="decision" value="APPROVED">Onaylıyorum</button>
          <button className="btn btn-ghost" type="submit" name="decision" value="REJECTED">Onaylamıyorum</button>
        </form>
      </div>
    </main>
  );
}
