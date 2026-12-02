import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getStudentSignupEnabled } from "@/lib/flags";
import { turnstileRequiredInProduction } from "@/lib/turnstile";

export default async function RegisterPage() {
  const session = await auth();
  if (session?.user) redirect("/");

  if (!(await getStudentSignupEnabled()) || turnstileRequiredInProduction()) {
    return (
      <div className="space-y-3">
        <h2 className="text-xl font-black">Öğrenci kaydı kapalı</h2>
        <p className="text-sm muted">
          Öğrenci kayıtları yönetici tarafından henüz açılmadı. Öğretmen veya yönetici
          hesabın varsa giriş yapabilirsin.
        </p>
        <a className="btn w-full" href="/giris">Girişe dön</a>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-black">Sınıf arkadaşını bul</h2>
      <RegisterForm turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || ""} />
      <p className="text-xs muted">
        Veli e-postası verirsen hesabın veli onayına gönderilir. Onay tamamlanana kadar
        temel özellikler sınırlı olabilir.
      </p>
    </div>
  );
}
