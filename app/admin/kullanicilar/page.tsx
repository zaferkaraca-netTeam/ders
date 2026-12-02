import { prisma } from "@/lib/db";
import { approveTeacher, deleteUser, toggleUserActive, updateUserRole } from "./actions";

const ROLE_LABEL: Record<string, string> = { ADMIN: "Yönetici", TEACHER: "Öğretmen", STUDENT: "Öğrenci" };
const CONSENT_LABEL: Record<string, string> = { PENDING: "Bekliyor", APPROVED: "Onaylı", REJECTED: "Reddedildi" };

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; mesaj?: string }>;
}) {
  const { q = "", mesaj } = await searchParams;
  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { profile: { include: { guardians: true } } },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Kullanıcılar</h1>
          <p className="mt-1 text-sm muted">Rol, öğretmen onayı, hesap durumu ve veli onayı.</p>
        </div>
        <form className="flex gap-2">
          <input name="q" defaultValue={q} className="input !w-64" placeholder="E-posta veya ad ara" />
          <button className="btn" type="submit">Ara</button>
        </form>
      </div>

      {mesaj ? <p className="rounded-xl bg-indigo-50 px-3 py-2 text-sm text-[var(--brand)]">{mesaj}</p> : null}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-[var(--line)] bg-slate-50 text-xs uppercase muted">
            <tr>
              <th className="p-3">Kullanıcı</th>
              <th className="p-3">Rol</th>
              <th className="p-3">Veli onayı</th>
              <th className="p-3">Durum</th>
              <th className="p-3">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {users.map((user) => {
              const guardian = user.profile?.guardians[0];
              return (
                <tr key={user.id}>
                  <td className="p-3">
                    <p className="font-bold">{user.name || "—"}</p>
                    <p className="text-xs muted">{user.email}</p>
                  </td>
                  <td className="p-3">
                    <form action={updateUserRole} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={user.id} />
                      <select name="role" defaultValue={user.role} className="input !w-32 !p-2 text-sm">
                        {Object.entries(ROLE_LABEL).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                      <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Kaydet</button>
                    </form>
                  </td>
                  <td className="p-3">
                    {guardian ? (
                      <span className={guardian.consentStatus === "APPROVED" ? "font-bold text-emerald-700" : "font-bold text-amber-700"}>
                        {CONSENT_LABEL[guardian.consentStatus]}
                      </span>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td className="p-3">
                    <span className={user.isActive ? "font-bold text-emerald-700" : "font-bold text-red-700"}>
                      {user.isActive ? "Aktif" : "Askıda"}
                    </span>
                    {user.role === "TEACHER" && !user.teacherApprovedAt ? (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Onay bekliyor</span>
                    ) : null}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      {user.role === "TEACHER" && !user.teacherApprovedAt ? (
                        <form action={approveTeacher}>
                          <input type="hidden" name="userId" value={user.id} />
                          <button className="btn !px-2 !py-1 text-xs" type="submit">Onayla</button>
                        </form>
                      ) : null}
                      <form action={toggleUserActive}>
                        <input type="hidden" name="userId" value={user.id} />
                        <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">
                          {user.isActive ? "Askıya al" : "Aktifleştir"}
                        </button>
                      </form>
                      <form action={deleteUser}>
                        <input type="hidden" name="userId" value={user.id} />
                        <button className="rounded-lg border border-red-200 px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-50" type="submit">
                          Sil
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {users.length === 0 ? <p className="p-5 text-sm muted">Kullanıcı bulunamadı.</p> : null}
      </div>
    </div>
  );
}
