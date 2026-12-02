import Link from "next/link";
import { prisma } from "@/lib/db";
import { setQuestionStatus } from "./actions";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { PENDING: "Bekliyor", VERIFIED: "Doğrulandı", REJECTED: "Reddedildi" };

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ subjectId?: string; status?: string }>;
}) {
  const { subjectId, status } = await searchParams;
  const subjects = await prisma.subject.findMany({
    where: { questionGenerationEnabled: true },
    orderBy: { name: "asc" },
    include: { level: true },
  }).catch(() => []);
  const questions = await prisma.question.findMany({
    where: { ...(status ? { status: status as "PENDING" | "VERIFIED" | "REJECTED" } : {}), ...(subjectId ? { outcome: { subjectId } } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { outcome: { include: { subject: true, components: true } } },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Soru Bankası</h1>
          <p className="mt-1 text-sm muted">Üretilen soruları filtrele, doğrula veya reddet.</p>
        </div>
        <Link className="btn" href="/admin/sorular/uret">Soru üret</Link>
      </div>
      <form className="card flex flex-wrap items-end gap-2 p-4">
        <select name="subjectId" defaultValue={subjectId || ""} className="input !w-80">
          <option value="">Tüm dersler</option>
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} — {subject.level.name}</option>)}
        </select>
        <select name="status" defaultValue={status || ""} className="input !w-48">
          <option value="">Tüm durumlar</option>
          {Object.entries(STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button className="btn" type="submit">Filtrele</button>
      </form>
      <div className="space-y-3">
        {questions.map((question) => {
          const options = Array.isArray(question.options) ? question.options as { label?: string; text?: string; rationale?: string }[] : [];
          const solution = Array.isArray(question.solution) ? question.solution as string[] : [];
          return (
            <section key={question.id} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--brand)]">{question.outcome.code} · {question.type} · {question.difficulty}/5 · {question.bloom} · {STATUS[question.status] || question.status}</div>
                <span className="text-xs muted">{question.outcome.subject.name}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap font-bold">{question.stem}</p>
              <ol className="mt-2 grid gap-1 text-sm md:grid-cols-2">
                {options.map((option) => <li key={option.label} className="rounded-lg bg-slate-50 p-2"><b>{option.label})</b> {option.text}{option.rationale ? <span className="ml-1 text-xs muted">— {option.rationale}</span> : null}</li>)}
              </ol>
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-bold">Çözüm / doğrulama</summary><ol className="mt-2 list-decimal space-y-1 pl-5">{solution.map((step, index) => <li key={index}>{step}</li>)}</ol><p className="mt-2 text-xs muted">{question.validationNotes || "—"}</p></details>
              <div className="mt-3 flex gap-2">
                <form action={setQuestionStatus}><input type="hidden" name="id" value={question.id} /><input type="hidden" name="status" value="VERIFIED" /><button className="btn !px-2 !py-1 text-xs" type="submit">Onayla</button></form>
                <form action={setQuestionStatus}><input type="hidden" name="id" value={question.id} /><input type="hidden" name="status" value="REJECTED" /><button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Reddet</button></form>
                <form action={setQuestionStatus}><input type="hidden" name="id" value={question.id} /><input type="hidden" name="status" value="PENDING" /><button className="btn btn-ghost !px-2 !py-1 text-xs" type="submit">Beklemeye al</button></form>
              </div>
            </section>
          );
        })}
        {questions.length === 0 ? <p className="card p-5 text-sm muted">Soru yok. “Soru üret” ile başla.</p> : null}
      </div>
    </div>
  );
}
