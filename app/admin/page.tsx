import { requireRole } from "@/lib/authz";
import { signOutAction } from "@/app/(app)/actions";

export default async function AdminHomePage() {
  const { session } = await requireRole("ADMIN");

  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="card p-6">
        <p className="text-sm font-bold text-[var(--brand)]">Yönetici alanı</p>
        <h1 className="mt-1 text-2xl font-black">Merhaba {session.user.name || "admin"}</h1>
        <p className="mt-2 text-sm muted">
          Admin paneli Faz 2&apos;de açılacak. Bu aşamada rol doğrulaması ve güvenli yönlendirme aktif.
        </p>
        <form action={signOutAction} className="mt-5">
          <button className="btn btn-ghost" type="submit">Çıkış yap</button>
        </form>
      </div>
    </main>
  );
}
