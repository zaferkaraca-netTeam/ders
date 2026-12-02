import { PrismaClient } from "@prisma/client";
import { spawn } from "node:child_process";

const prisma = new PrismaClient();

function runImport(jobId: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["tsx", "scripts/tymm-import.ts", jobId], { stdio: "inherit", env: process.env });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const jobId = process.argv[2];
  if (!jobId) throw new Error("Job id gerekli");
  const changes = await prisma.tymmChange.findMany({ where: { jobId, appliedAt: null } });
  if (changes.length === 0) throw new Error("Uygulanacak fark yok");
  await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { status: "RUNNING", startedAt: new Date(), message: "Onaylanan fark uygulanıyor" } });
  const code = await runImport(jobId);
  if (code !== 0) throw new Error(`İçe aktarma başarısız (${code})`);

  for (const change of changes) {
    const payload = (change.payload || {}) as { id?: string };
    if (change.changeType !== "REMOVED" || !payload.id) continue;
    if (change.entityType === "Unit") {
      await prisma.unit.update({ where: { id: payload.id }, data: { status: "ARCHIVED" } }).catch(() => undefined);
      await prisma.topic.updateMany({ where: { unitId: payload.id }, data: { status: "ARCHIVED" } });
      await prisma.outcome.updateMany({ where: { unitId: payload.id }, data: { status: "ARCHIVED" } });
    } else if (change.entityType === "Topic") {
      await prisma.topic.update({ where: { id: payload.id }, data: { status: "ARCHIVED" } }).catch(() => undefined);
    } else if (change.entityType === "Outcome") {
      await prisma.outcome.update({ where: { id: payload.id }, data: { status: "ARCHIVED" } }).catch(() => undefined);
    }
  }
  await prisma.tymmChange.updateMany({ where: { jobId, appliedAt: null }, data: { appliedAt: new Date() } });
  const counts = await prisma.tymmChange.groupBy({ by: ["changeType"], where: { jobId }, _count: { _all: true } });
  await prisma.tymmSyncJob.update({
    where: { id: jobId },
    data: { status: "DONE", finishedAt: new Date(), message: `Uygulandı ${counts.map((item) => `${item.changeType}:${item._count._all}`).join(" ")}` },
  });
  console.log(JSON.stringify({ jobId, applied: changes.length, counts }, null, 2));
}

main().catch(async (error) => {
  const jobId = process.argv[2];
  if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { status: "FAILED", finishedAt: new Date(), message: error instanceof Error ? error.message : String(error) } }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
