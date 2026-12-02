import { requireStudentProfile } from "@/lib/student";

export default async function ProfilePage() {
  const { session, profile } = await requireStudentProfile();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Profil</h1>
        <p className="mt-1 text-sm muted">Hesap ve sınıf arkadaşı bilgilerin.</p>
      </div>

      <section className="card p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-4xl" aria-hidden>
            {profile.agentAvatar}
          </div>
          <div>
            <h2 className="text-lg font-black">{profile.agentName}</h2>
            <p className="text-sm muted">Sınıf arkadaşın · {profile.grade}. sınıf</p>
          </div>
        </div>
      </section>

      <section className="card divide-y divide-[var(--line)] p-0">
        <div className="flex items-center justify-between p-4">
          <span className="text-sm muted">Ad</span>
          <span className="font-bold">{session.user.name || "—"}</span>
        </div>
        <div className="flex items-center justify-between p-4">
          <span className="text-sm muted">E-posta</span>
          <span className="font-bold">{session.user.email || "—"}</span>
        </div>
        <div className="flex items-center justify-between p-4">
          <span className="text-sm muted">Sınıf</span>
          <span className="font-bold">{profile.grade}</span>
        </div>
        <div className="flex items-center justify-between p-4">
          <span className="text-sm muted">Veli e-postası</span>
          <span className="font-bold">{profile.guardianEmail || "Eklenmedi"}</span>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-black">Derslerim</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {profile.subjects.map(({ subject }) => (
            <span key={subject.id} className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-bold text-[var(--brand)]">
              {subject.name}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
