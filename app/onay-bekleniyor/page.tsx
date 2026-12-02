import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { signOutAction } from "@/app/(app)/actions";

export default async function AdminApprovalWaitingPage() {
  const { user } = await requireRole("STUDENT");
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { adminApprovalStatus: true },
  });
  if (profile?.adminApprovalStatus !== "PENDING" && profile?.adminApprovalStatus !== "REJECTED") {
    redirect("/");
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center p-5">
      <div className="card w-full p-6 text-center">
        <div className="text-4xl" aria-hidden>⏳</div>
        <h1 className="mt-3 text-2xl font-black">Admin onayı bekleniyor</h1>
        <p className="mt-2 text-sm muted">Bu veli e-postasıyla birden fazla öğrenci kayıtlı. Güvenlik için kaydın yönetici onayı bekliyor.</p>
        <form action={signOutAction} className="mt-5">
          <button className="btn btn-ghost" type="submit">Çıkış yap</button>
        </form>
      </div>
    </main>
  );
}
