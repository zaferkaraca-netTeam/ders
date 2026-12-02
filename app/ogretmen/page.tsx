import { requireApprovedTeacher } from "@/lib/authz";
import { signOutAction } from "@/app/(app)/actions";

export default async function TeacherHomePage() {
  const { session } = await requireApprovedTeacher();

  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="card p-6">
        <p className="text-sm font-bold text-[var(--brand)]">Öğretmen alanı</p>
        <h1 className="mt-1 text-2xl font-black">Merhaba {session.user.name || "öğretmen"}</h1>
        <p className="mt-2 text-sm muted">
          Öğretmen paneli Faz 4&apos;te açılacak. Hesabın onaylı; sınıf ve içerik yönetimi yakında.
        </p>
        <form action={signOutAction} className="mt-5">
          <button className="btn btn-ghost" type="submit">Çıkış yap</button>
        </form>
      </div>
    </main>
  );
}
