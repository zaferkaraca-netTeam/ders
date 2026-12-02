import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { generateQuestionsForOutcome } from "../lib/questions/engine";
const prisma = new PrismaClient();
async function main() {
  const slug = process.argv[2] || "ortaokul-matematik-dersi-7";
  const count = Math.max(1, Number(process.argv[3] || 1));
  const subject = await prisma.subject.findFirst({ where: { slug }, include: { units: { orderBy: { order: "asc" }, include: { outcomes: { orderBy: { code: "asc" } } } } } });
  if (!subject) throw new Error("SUBJECT_NOT_FOUND");
  await prisma.subject.update({ where: { id: subject.id }, data: { questionGenerationEnabled: true } });
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  let verified = 0, rejected = 0;
  for (const unit of subject.units) {
    for (const outcome of unit.outcomes) {
      const result = await generateQuestionsForOutcome(outcome.id, count, admin?.id);
      verified += result.filter((item) => item.status === "VERIFIED").length;
      rejected += result.filter((item) => item.status === "REJECTED").length;
      console.log(`${unit.title} / ${outcome.code}: ${result.map((item) => item.status).join(",")}`);
    }
  }
  console.log(JSON.stringify({ subject: subject.name, verified, rejected }, null, 2));
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
