import { requireRole } from "@/lib/authz";
import { signOutAction } from "@/app/(app)/actions";

export default async function TeacherWaitingPage() {
  await requireRole("TEACHER");
  return (
    <main className="mx-auto max-w-xl p-5 py-10">
      <div className="card p-6 text-center">
        <div className="text-4xl" aria-hidden>⏳</div>
        <h1 className="mt-3 text-2xl font-black">Öğretmen onayı bekleniyor</h1>
        <p className="mt-2 text-sm muted">Hesabın yönetici tarafından onaylanana kadar öğretmen paneline erişemezsin.</p>
        <form action={signOutAction} className="mt-5">
          <button className="btn btn-ghost" type="submit">Çıkış yap</button>
        </form>
      </div>
    </main>
  );
}
