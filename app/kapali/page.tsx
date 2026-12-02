import { signOutAction } from "@/app/(app)/actions";

export default function ClosedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <div className="card max-w-md p-6 text-center">
        <div className="text-4xl" aria-hidden>🔒</div>
        <h1 className="mt-3 text-2xl font-black">Öğrenci alanı şu anda kapalı</h1>
        <p className="mt-2 text-sm muted">
          Öğrenci kayıtları ve öğrenci ekranları yönetici tarafından açılana kadar kullanılamaz.
        </p>
        <a className="btn mt-5 inline-flex" href="/giris">Girişe dön</a>
        <form action={signOutAction} className="mt-3">
          <button className="text-sm font-bold text-[var(--brand)]" type="submit">Oturumu kapat</button>
        </form>
      </div>
    </main>
  );
}
