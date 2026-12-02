import Link from "next/link";
import { requestPasswordReset } from "./actions";
import { Turnstile } from "@/components/auth/Turnstile";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string }>;
}) {
  const { mesaj } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-5">
      <div className="card w-full p-6">
        <h1 className="text-2xl font-black">Şifremi unuttum</h1>
        <p className="mt-1 text-sm muted">E-postanı yaz; kayıtlıysa sıfırlama bağlantısı göndereceğiz.</p>
        {mesaj === "gonderildi" ? <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">E-posta kayıtlıysa bağlantı gönderildi.</p> : null}
        <form action={requestPasswordReset} className="mt-4 space-y-3">
          <input name="email" type="email" className="input" placeholder="E-posta" required />
          <Turnstile siteKey={process.env.TURNSTILE_SITE_KEY || ""} />
          <button className="btn w-full" type="submit">Bağlantı gönder</button>
        </form>
        <Link className="mt-4 block text-center text-sm font-bold text-[var(--brand)]" href="/giris">Girişe dön</Link>
      </div>
    </main>
  );
}
