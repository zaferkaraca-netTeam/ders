import { getStudentSignupEnabled } from "@/lib/settings";
import { toggleStudentSignup } from "./actions";

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string }>;
}) {
  const { mesaj } = await searchParams;
  const signup = await getStudentSignupEnabled();
  const smtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Ayarlar</h1>
        <p className="mt-1 text-sm muted">Öğrenci kaydı ve entegrasyon durumu.</p>
      </div>
      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{mesaj}</p> : null}

      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="font-black">Öğrenci kaydı</h2>
          <p className="mt-1 text-sm muted">Kapatıldığında yeni öğrenci kaydı ve öğrenci ekranları erişilemez.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={signup ? "font-bold text-emerald-700" : "font-bold text-red-700"}>{signup ? "Açık" : "Kapalı"}</span>
          <form action={toggleStudentSignup}>
            <button className={signup ? "btn btn-ghost" : "btn"} type="submit">{signup ? "Kapat" : "Aç"}</button>
          </form>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-black">E-posta / SMTP</h2>
        <p className="mt-1 text-sm muted">{smtp ? "SMTP yapılandırılmış." : "SMTP yapılandırılmamış; veli onay e-postaları sunucu günlüğüne yazılır."}</p>
        <p className="mt-2 text-xs muted">SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM ortam değişkenleriyle yönetilir.</p>
      </section>

      <section className="card p-5">
        <h2 className="font-black">LLM</h2>
        <p className="mt-1 text-sm muted">LLM bağlantısı Faz 3&apos;te eklenecek; model ve limit ayarları o aşamada yönetilecek.</p>
      </section>
    </div>
  );
}
