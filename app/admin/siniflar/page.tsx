import { prisma } from "@/lib/db";

export default async function AdminClassroomsPage() {
  const classrooms = await prisma.classroom.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      teacher: { select: { name: true, email: true } },
      level: true,
      _count: { select: { enrollments: true } },
    },
    take: 100,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Sınıflar</h1>
        <p className="mt-1 text-sm muted">Öğretmenlerin sınıfları ve öğrenci sayıları.</p>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead className="border-b border-[var(--line)] bg-slate-50 text-xs uppercase muted">
            <tr>
              <th className="p-3">Sınıf</th>
              <th className="p-3">Seviye</th>
              <th className="p-3">Öğretmen</th>
              <th className="p-3">Öğrenci</th>
              <th className="p-3">Kod</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {classrooms.map((classroom) => (
              <tr key={classroom.id}>
                <td className="p-3 font-bold">{classroom.name}</td>
                <td className="p-3">{classroom.level.name}</td>
                <td className="p-3">
                  <p className="font-bold">{classroom.teacher.name || "—"}</p>
                  <p className="text-xs muted">{classroom.teacher.email}</p>
                </td>
                <td className="p-3">{classroom._count.enrollments}</td>
                <td className="p-3 font-mono text-xs">{classroom.joinCode}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {classrooms.length === 0 ? <p className="p-5 text-sm muted">Henüz sınıf yok. Öğretmen paneli Faz 4&apos;te açılacak.</p> : null}
      </div>
    </div>
  );
}
