import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { generateQuestionsForOutcome } from "../lib/questions/engine";

const prisma = new PrismaClient();

async function main() {
  const startedAt = new Date();
  const subject = await prisma.subject.findFirst({ where: { slug: "ilkokul-matematik-dersi-2" }, include: { units: { where: { sourceId: "45" }, include: { outcomes: { orderBy: { code: "asc" } } } } } });
  const unit = subject?.units[0];
  if (!subject || !unit) throw new Error("Örnek tema bulunamadı");
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  const summary = { outcomes: unit.outcomes.length, generated: 0, verified: 0, rejected: 0, reasons: {} as Record<string, number>, inputTokens: 0, outputTokens: 0, cost: 0 };
  for (const outcome of unit.outcomes) {
    const result = await generateQuestionsForOutcome(outcome.id, 5, admin?.id);
    summary.generated += result.length;
    for (const item of result) {
      if (item.status === "VERIFIED") summary.verified += 1;
      else {
        summary.rejected += 1;
        const reason = item.reason || "bilinmeyen";
        summary.reasons[reason.slice(0, 120)] = (summary.reasons[reason.slice(0, 120)] || 0) + 1;
      }
    }
    console.log(`${outcome.code}: ${result.filter((item) => item.status === "VERIFIED").length}/5`);
  }
  const usage = await prisma.usageLog.aggregate({ where: { kind: "LLM", createdAt: { gte: startedAt } }, _sum: { promptTokens: true, completionTokens: true, cost: true } });
  summary.inputTokens = usage._sum.promptTokens || 0;
  summary.outputTokens = usage._sum.completionTokens || 0;
  summary.cost = Number(usage._sum.cost || 0);
  const examples = await prisma.question.findMany({ where: { outcome: { unitId: unit.id } }, orderBy: { createdAt: "desc" }, take: 5, include: { outcome: true } });
  console.log(JSON.stringify(summary, null, 2));
  for (const q of examples) console.log(JSON.stringify({ code: q.outcome.code, stem: q.stem, options: q.options, answer: q.correctAnswer, solution: q.solution, hint: q.hint }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
