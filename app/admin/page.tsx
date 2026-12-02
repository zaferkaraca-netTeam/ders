import { prisma } from "@/lib/db";

function number(value: number | null | undefined) {
  return new Intl.NumberFormat("tr-TR").format(value || 0);
}

function money(value: unknown) {
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(Number(value || 0));
}

export default async function AdminDashboardPage() {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [users, activeDay, activeWeek, roles, attempts, questions, rejected, usage, recentAudit] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { lastLoginAt: { gte: dayAgo } } }),
    prisma.user.count({ where: { lastLoginAt: { gte: weekAgo } } }),
    prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
    prisma.attempt.count(),
    prisma.question.count(),
    prisma.question.count({ where: { status: "REJECTED" } }),
    prisma.usageLog.aggregate({ _sum: { promptTokens: true, completionTokens: true, cost: true }, _count: { _all: true } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
  ]);

  const roleCount = Object.fromEntries(roles.map((row) => [row.role, row._count._all]));
  const invalidRate = questions > 0 ? (rejected / questions) * 100 : 0;
  const roleLabels: Record<string, string> = { ADMIN: "Yönetici", TEACHER: "Öğretmen", STUDENT: "Öğrenci" };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">Durum</h1>
        <p className="mt-1 text-sm muted">Sistemin genel görünümü.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Toplam kullanıcı" value={number(users)} detail={"Bugün aktif: " + number(activeDay) + " · Hafta: " + number(activeWeek)} />
        <Stat label="Çözülen soru" value={number(attempts)} detail={`${number(questions)} soru havuzda`} />
        <Stat label="LLM çağrısı" value={number(usage._count._all)} detail={`${number((usage._sum.promptTokens || 0) + (usage._sum.completionTokens || 0))} token`} />
        <Stat label="Tahmini maliyet" value={money(usage._sum.cost)} detail="Kullanım kayıtlarından" />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <section className="card p-5">
          <h2 className="font-black">Rol dağılımı</h2>
          <div className="mt-3 space-y-2 text-sm">
            {Object.entries(roleLabels).map(([role, label]) => (
              <div key={role} className="flex items-center justify-between">
                <span className="muted">{label}</span>
                <span className="font-bold">{number(roleCount[role])}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-black">İçerik sağlığı</h2>
          <p className="mt-3 text-sm muted">Doğrulamadan geçemeyen soru oranı</p>
          <p className="mt-1 text-2xl font-black">{invalidRate.toFixed(1)}%</p>
          <p className="mt-2 text-xs muted">{number(rejected)} reddedilen / {number(questions)} toplam</p>
        </section>
        <section className="card p-5">
          <h2 className="font-black">Kuyruk</h2>
          <p className="mt-3 text-sm muted">Faz 3&apos;te LLM/PDF kuyruğu eklenecek.</p>
          <span className="mt-2 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">Bekleyen: —</span>
        </section>
      </div>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-black">Son denetim kayıtları</h2>
          <a className="text-sm font-bold text-[var(--brand)]" href="/admin/kayitlar">Tümü →</a>
        </div>
        {recentAudit.length === 0 ? (
          <p className="mt-3 text-sm muted">Henüz denetim kaydı yok.</p>
        ) : (
          <div className="mt-3 divide-y divide-[var(--line)] text-sm">
            {recentAudit.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-bold">{log.action}</span>
                <span className="muted">{log.entityType} · {log.createdAt.toLocaleString("tr-TR")}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm muted">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
      <p className="mt-1 text-xs muted">{detail}</p>
    </div>
  );
}
