import Link from "next/link";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/tokens";
import { setPasswordAction } from "./actions";

export default async function SetPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ hata?: string }>;
}) {
  const { token } = await params;
  const { hata } = await searchParams;
  if (token === "gecersiz") {
    return <InvalidToken />;
  }
  const row = await prisma.actionToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { email: true, name: true } } },
  });
  if (!row || row.usedAt || row.expiresAt < new Date()) return <InvalidToken />;

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-5">
      <div className="card w-full p-6">
        <h1 className="text-2xl font-black">Şifreni belirle</h1>
        <p className="mt-1 text-sm muted">{row.user.email} hesabı için yeni şifre.</p>
        <form action={setPasswordAction} className="mt-4 space-y-3">
          <input type="hidden" name="token" value={token} />
          <input name="password" type="password" className="input" placeholder="Yeni şifre (en az 8 karakter)" minLength={8} required />
          <input name="passwordConfirm" type="password" className="input" placeholder="Yeni şifre tekrar" minLength={8} required />
          {hata ? <p className="text-sm text-red-700">Şifreler eşleşmiyor veya çok kısa.</p> : null}
          <button className="btn w-full" type="submit">Şifreyi kaydet</button>
        </form>
        <Link className="mt-4 block text-center text-sm font-bold text-[var(--brand)]" href="/giris">Girişe dön</Link>
      </div>
    </main>
  );
}

function InvalidToken() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-5">
      <div className="card w-full p-6 text-center">
        <h1 className="text-xl font-black">Bağlantı geçersiz</h1>
        <p className="mt-2 text-sm muted">Bu bağlantı kullanılmış veya süresi dolmuş.</p>
        <Link className="btn mt-4 inline-flex" href="/sifre-sifirla">Yeni bağlantı iste</Link>
      </div>
    </main>
  );
}
