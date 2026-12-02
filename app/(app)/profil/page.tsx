import { requireStudentProfile } from "@/lib/student";

export default async function ProfilePage() {
  const { session, profile } = await requireStudentProfile({ allowPendingGuardian: true });
  const guardian = profile.guardians[0];
  const relationLabel =
    guardian?.relation === "MOTHER" ? "Anne" : guardian?.relation === "FATHER" ? "Baba" : "Diğer";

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
            <p className="text-sm muted">Sınıf arkadaşın · {profile.level?.name || "Seviye seçilmedi"}</p>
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
          <span className="font-bold">{profile.educationSystem?.name || "—"} · {profile.level?.name || "Seçilmedi"}</span>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-black">Veli bilgisi</h2>
        {guardian ? (
          <div className="mt-3 space-y-1 text-sm">
            <p><span className="font-bold">{guardian.fullName}</span> · {relationLabel}</p>
            <p className="muted">{guardian.email}</p>
            <p className={guardian.consentStatus === "APPROVED" ? "font-bold text-emerald-700" : "font-bold text-amber-700"}>
              Onay durumu: {guardian.consentStatus === "APPROVED" ? "Onaylandı" : "Bekliyor"}
            </p>
            <p className="text-xs muted">Veline hangi bilgilerin gittiğini profil açıklamasında görebilirsin.</p>
          </div>
        ) : (
          <p className="mt-2 text-sm muted">Veli bilgisi eklenmemiş.</p>
        )}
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
