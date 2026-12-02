import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { signOutAction } from "@/app/(app)/actions";
import { resendGuardianConsent } from "./actions";

export default async function WaitingGuardianPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string; hata?: string }>;
}) {
  const { user } = await requireRole("STUDENT");
  const { mesaj, hata } = await searchParams;
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: { guardians: { orderBy: { createdAt: "asc" } } },
  });
  if (!profile) redirect("/karsilama");
  if (profile.guardians.some((g) => g.consentStatus === "APPROVED")) redirect("/ana-sayfa");

  const guardian = profile.guardians[0];
  return (
    <main className="mx-auto max-w-xl p-5 py-10">
      <div className="card p-6 text-center">
        <div className="text-4xl" aria-hidden>🛡️</div>
        <h1 className="mt-3 text-2xl font-black">Veli onayı bekleniyor</h1>
        <p className="mt-2 text-sm muted">
          {guardian ? `${guardian.fullName} adlı velinin e-postasına onay bağlantısı gönderildi.` : "Veli bilgisi bulunamadı."}
          {" "}Onay tamamlanana kadar yalnızca profilini görebilirsin.
        </p>
        {mesaj === "gonderildi" ? <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Bağlantı yeniden gönderildi.</p> : null}
        {hata ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">İşlem yapılamadı.</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <form action={resendGuardianConsent}>
            <button className="btn" type="submit">Bağlantıyı yeniden gönder</button>
          </form>
          <a className="btn btn-ghost" href="/profil">Profilim</a>
          <form action={signOutAction}>
            <button className="btn btn-ghost" type="submit">Çıkış</button>
          </form>
        </div>
      </div>
    </main>
  );
}
