import { prisma } from "@/lib/db";
import { requireStudentProfile } from "@/lib/student";

export default async function NotesPage() {
  const { profile } = await requireStudentProfile();
  const notes = await prisma.note.findMany({
    where: { profileId: profile.id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Notlarım</h1>
        <p className="mt-1 text-sm muted">Ders notları ve akılda tutucular burada birikecek.</p>
      </div>

      {notes.length === 0 ? (
        <div className="card p-6 text-sm muted">
          Henüz notun yok. Konu anlatımı ve akılda tutucular eklendiğinde burada görünecek.
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <article key={note.id} className="card p-5">
              <h2 className="font-black">{note.title}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm muted">{note.content}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
