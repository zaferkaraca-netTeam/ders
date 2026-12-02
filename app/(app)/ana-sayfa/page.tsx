import Link from "next/link";
import { requireStudentProfile } from "@/lib/student";

export default async function HomePage() {
  const { session, profile } = await requireStudentProfile();
  const subjects = profile.subjects.map((item) => item.subject).filter((subject) => subject.status === "PUBLISHED" && subject.level.status === "PUBLISHED");

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden p-6">
        <p className="text-sm font-bold text-[var(--brand)]">Bugünün planı</p>
        <h1 className="mt-1 text-2xl font-black">
          Merhaba {session.user.name?.split(" ")[0] || "arkadaş"}! Ben {profile.agentName}.
        </h1>
        <p className="mt-2 max-w-2xl text-sm muted">
          {profile.level?.name || "Seviye seçilmedi"} seviyesinde derslerde birlikte çalışacağız. Önce bir ders seç, konuyu
          adım adım konuşalım; sonra sorularla pekiştirelim.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="btn" href="/dersler">Derslerime git</Link>
          <Link className="btn btn-ghost" href="/profil">Profilimi düzenle</Link>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-black">Derslerim</h2>
            <p className="text-sm muted">Seçtiğin derslerden birine gir.</p>
          </div>
          <Link className="text-sm font-bold text-[var(--brand)]" href="/dersler">Tümü</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {subjects.map((subject) => (
            <Link key={subject.id} href={`/dersler/${subject.id}`} className="card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-black">{subject.name}</h3>
                  <p className="mt-1 text-sm muted">{subject.description || "Konuları birlikte çalışalım."}</p>
                </div>
                <span className="text-2xl" aria-hidden>📘</span>
              </div>
            </Link>
          ))}
          {subjects.length === 0 ? (
            <p className="card p-5 text-sm muted">Henüz ders seçmedin. Profilinden ders ekleyebilirsin.</p>
          ) : null}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-black">Sıradaki adım</h2>
        <p className="mt-1 text-sm muted">
          Bir derse girip ilk konuyu seç. Konu anlatımı ve çalışma soruları bir sonraki
          aşamada açılacak.
        </p>
      </section>
    </div>
  );
}
