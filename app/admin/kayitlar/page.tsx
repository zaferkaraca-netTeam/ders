import { prisma } from "@/lib/db";

export default async function AdminRecordsPage() {
  const [audit, usage] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 80 }),
    prisma.usageLog.findMany({ orderBy: { createdAt: "desc" }, take: 80, include: { user: { select: { email: true } }, profile: { include: { user: { select: { email: true } } } } } }),
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Kayıtlar</h1>
          <p className="mt-1 text-sm muted">Denetim ve kullanım kayıtları.</p>
        </div>
        <div className="flex gap-2">
          <a className="btn btn-ghost !px-3 !py-2 text-sm" href="/admin/kayitlar/audit-csv">Audit CSV</a>
          <a className="btn btn-ghost !px-3 !py-2 text-sm" href="/admin/kayitlar/usage-csv">Kullanım CSV</a>
        </div>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="border-b border-[var(--line)] p-4 font-black">Denetim kayıtları</h2>
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase muted"><tr><th className="p-3">Zaman</th><th className="p-3">Aktör</th><th className="p-3">Eylem</th><th className="p-3">Varlık</th></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {audit.map((row) => (
              <tr key={row.id}>
                <td className="p-3 whitespace-nowrap">{row.createdAt.toLocaleString("tr-TR")}</td>
                <td className="p-3 font-mono text-xs">{row.actorId?.slice(0, 8) || "sistem"}</td>
                <td className="p-3 font-bold">{row.action}</td>
                <td className="p-3">{row.entityType} {row.entityId ? `· ${row.entityId.slice(0, 8)}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {audit.length === 0 ? <p className="p-4 text-sm muted">Kayıt yok.</p> : null}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="border-b border-[var(--line)] p-4 font-black">Kullanım kayıtları</h2>
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase muted"><tr><th className="p-3">Zaman</th><th className="p-3">Kullanıcı</th><th className="p-3">Tür</th><th className="p-3">Token</th><th className="p-3">Maliyet</th></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {usage.map((row) => (
              <tr key={row.id}>
                <td className="p-3 whitespace-nowrap">{row.createdAt.toLocaleString("tr-TR")}</td>
                <td className="p-3">{row.user?.email || row.profile?.user.email || "sistem"}</td>
                <td className="p-3">{row.kind}</td>
                <td className="p-3">{row.promptTokens + row.completionTokens}</td>
                <td className="p-3">${Number(row.cost).toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {usage.length === 0 ? <p className="p-4 text-sm muted">Kullanım kaydı yok.</p> : null}
      </section>
    </div>
  );
}
