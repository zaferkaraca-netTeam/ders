import Link from "next/link";
import { requireStudentProfile } from "@/lib/student";

export default async function SubjectsPage() {
  const { profile } = await requireStudentProfile();
  const subjects = profile.subjects.map(({ subject }) => subject).filter((subject) => subject.status === "PUBLISHED" && subject.level.status === "PUBLISHED");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Dersler</h1>
        <p className="mt-1 text-sm muted">Ders seç, ünite ve konuları gör.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {subjects.map((subject) => (
          <Link key={subject.id} href={`/dersler/${subject.id}`} className="card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <h2 className="font-black">{subject.name}</h2>
            <p className="mt-1 text-sm muted">{subject.description || "MEB kazanımlarına göre konular."}</p>
            <span className="mt-4 inline-block text-sm font-bold text-[var(--brand)]">Konulara bak →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
