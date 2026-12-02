import { prisma } from "@/lib/db";
import { approveStudentRegistration, approveTeacher, assignGuardian, createInternalUser, deleteUser, toggleUserActive, updateStudentPlacement, updateUserEmail, updateUserRole } from "./actions";

const ROLE_LABEL: Record<string, string> = { ADMIN: "Yönetici", TEACHER: "Öğretmen", STUDENT: "Öğrenci" };
const CONSENT_LABEL: Record<string, string> = { PENDING: "Bekliyor", APPROVED: "Onaylı", REJECTED: "Reddedildi" };

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; mesaj?: string }>;
}) {
  const { q = "", mesaj } = await searchParams;
  const levels = await prisma.level.findMany({ orderBy: [{ educationSystem: { order: "asc" } }, { order: "asc" }, { name: "asc" }], include: { educationSystem: true } });
  const classrooms = await prisma.classroom.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, include: { level: true } });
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
    include: { profile: { include: { guardians: true, level: true, enrollments: { include: { classroom: true }, take: 1 } } } },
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

      <section className="card p-5">
        <h2 className="font-black">Kullanıcı ekle</h2>
        <form action={createInternalUser} className="mt-3 flex flex-wrap items-end gap-2">
          <input name="name" className="input !w-48" placeholder="Ad soyad" required />
          <input name="email" type="email" className="input !w-64" placeholder="E-posta" required />
          <select name="role" className="input !w-36" defaultValue="TEACHER">
            <option value="TEACHER">Öğretmen</option>
            <option value="ADMIN">Admin</option>
          </select>
          <button className="btn" type="submit">Ekle</button>
        </form>
        <p className="mt-2 text-xs muted">Şifre admin tarafından girilmez; kullanıcıya 48 saatlik tek kullanımlık bağlantı gönderilir.</p>
      </section>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[1300px] text-left text-sm">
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
                    <form action={updateUserEmail} className="mt-1 flex items-center gap-1">
                      <input type="hidden" name="userId" value={user.id} />
                      <input name="email" type="email" defaultValue={user.email || ""} className="input !w-56 !p-1 text-xs" required />
                      <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">E-postayı düzelt</button>
                    </form>
                    {user.profile ? (
                      <form action={updateStudentPlacement} className="mt-2 flex flex-wrap items-end gap-1">
                        <input type="hidden" name="userId" value={user.id} />
                        <select name="levelId" defaultValue={user.profile.levelId || ""} className="input !w-52 !p-1 text-xs">
                          <option value="">Seviye seç</option>
                          {levels.map((level) => <option key={level.id} value={level.id}>{level.educationSystem.name} — {level.name}</option>)}
                        </select>
                        <select name="classroomId" defaultValue={user.profile.enrollments[0]?.classroomId || ""} className="input !w-44 !p-1 text-xs">
                          <option value="">Sınıf yok</option>
                          {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name} ({classroom.level.name})</option>)}
                        </select>
                        <button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Sınıfı kaydet</button>
                      </form>
                    ) : null}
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
                    {user.profile ? (
                      <form action={assignGuardian} className="mt-2 flex max-w-md flex-wrap items-end gap-1">
                        <input type="hidden" name="userId" value={user.id} />
                        <input name="guardianName" defaultValue={guardian?.fullName || user.name || ""} className="input !w-36 !p-1 text-xs" placeholder="Veli adı" required />
                        <input name="guardianEmail" type="email" defaultValue={guardian?.email || ""} className="input !w-52 !p-1 text-xs" placeholder="Veli e-posta" required />
                        <select name="guardianRelation" defaultValue={guardian?.relation || "OTHER"} className="input !w-28 !p-1 text-xs">
                          <option value="MOTHER">Anne</option><option value="FATHER">Baba</option><option value="OTHER">Diğer</option>
                        </select>
                        <input name="guardianPhone" defaultValue={guardian?.phone || ""} className="input !w-32 !p-1 text-xs" placeholder="Telefon" />
                        <button className="btn !px-2 !py-1 text-xs" type="submit">Veli ata</button>
                      </form>
                    ) : null}
                  </td>
                  <td className="p-3">
                    <span className={user.isActive ? "font-bold text-emerald-700" : "font-bold text-red-700"}>
                      {user.isActive ? "Aktif" : "Askıda"}
                    </span>
                    {user.role === "TEACHER" && !user.teacherApprovedAt ? (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Onay bekliyor</span>
                    ) : null}
                    {user.profile?.adminApprovalStatus === "PENDING" ? (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Veli limiti</span>
                    ) : null}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      {user.profile?.adminApprovalStatus === "PENDING" ? (
                        <form action={approveStudentRegistration}>
                          <input type="hidden" name="userId" value={user.id} />
                          <button className="btn !px-2 !py-1 text-xs" type="submit">Öğrenciyi onayla</button>
                        </form>
                      ) : null}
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
                      <form action={deleteUser} className="flex items-center gap-1">
                        <input type="hidden" name="userId" value={user.id} />
                        <input name="confirmEmail" className="input !w-48 !p-1 text-xs" placeholder={user.email || "e-posta onayı"} />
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
