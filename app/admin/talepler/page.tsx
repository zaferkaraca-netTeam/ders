import { prisma } from "@/lib/db";
import { resolveCurriculumRequest } from "./actions";

export default async function CurriculumRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ mesaj?: string; hata?: string }>;
}) {
  const { mesaj, hata } = await searchParams;
  const requests = await prisma.curriculumRequest.findMany({
    orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
    take: 100,
    include: { profile: { include: { user: { select: { name: true, email: true } } } } },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Müfredat talepleri</h1>
        <p className="mt-1 text-sm muted">Öğrencinin aradığı ama sistemde olmayan eğitim sistemi/seviye/ders talepleri.</p>
      </div>
      {mesaj ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Talep çözüldü.</p> : null}
      {hata ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">Talep bulunamadı.</p> : null}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase muted"><tr><th className="p-3">Tarih</th><th className="p-3">Öğrenci</th><th className="p-3">Talep</th><th className="p-3">Ülke</th><th className="p-3">Durum</th></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {requests.map((request) => (
              <tr key={request.id}>
                <td className="p-3 whitespace-nowrap">{request.createdAt.toLocaleString("tr-TR")}</td>
                <td className="p-3">{request.profile?.user.email || "—"}</td>
                <td className="p-3">{request.requestedText}</td>
                <td className="p-3">{request.countryCode || "—"}</td>
                <td className="p-3">
                  {request.resolved ? <span className="font-bold text-emerald-700">Çözüldü</span> : (
                    <form action={resolveCurriculumRequest}>
                      <input type="hidden" name="id" value={request.id} />
                      <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Çözüldü işaretle</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {requests.length === 0 ? <p className="p-4 text-sm muted">Henüz talep yok.</p> : null}
      </div>
    </div>
  );
}
