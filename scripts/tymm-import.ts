import { PrismaClient } from "@prisma/client";
import { readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const prisma = new PrismaClient();
const SYSTEM_NAME = "Türkiye – MEB (Maarif Modeli)";
const DATA_DIR = path.resolve("data/tymm");

type Bundle = {
  kademe: string;
  kademeName: string;
  ders: { slug: string; name: string };
  sinif: { id: string; name: string };
  units: { title: string; topics: string[]; outcomes: { code: string; description: string }[] }[];
};

function gradeLabel(name: string, id: string): string {
  const match = name.match(/(\d+)\.\s*S[ıi]n[ıi]f/i);
  return match ? `${match[1]}. Sınıf` : name.replace(/^.*?\s(?:Dersi\s*)?/i, "").trim() || id;
}

async function jsonFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === ".cache" || entry.name === "summary.json" || entry.name === "import-summary.json") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await jsonFiles(full));
    else if (entry.name.endsWith(".json")) files.push(full);
  }
  return files;
}

async function main() {
  const jobId = process.argv[2];
  if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { status: "RUNNING", startedAt: new Date() } }).catch(() => undefined);
  const files = await jsonFiles(DATA_DIR);
  if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { total: files.length, processed: 0 } }).catch(() => undefined);

  const system = await prisma.educationSystem.upsert({
    where: { name: SYSTEM_NAME },
    update: {},
    create: { name: SYSTEM_NAME, countryCode: "TR", language: "tr", order: 0, status: "DRAFT" },
  });

  let processed = 0;
  const errors: string[] = [];
  for (const file of files) {
    let bundle: Bundle | null = null;
    try {
      bundle = JSON.parse(await readFile(file, "utf8")) as Bundle;
      if (!bundle?.kademe || !bundle?.ders?.slug || !bundle?.sinif?.id) throw new Error("Eksik alan");
      const grade = gradeLabel(bundle.sinif.name, bundle.sinif.id);
      const level = await prisma.level.upsert({
        where: { educationSystemId_name: { educationSystemId: system.id, name: `${bundle.kademeName} – ${grade}` } },
        update: {},
        create: { educationSystemId: system.id, name: `${bundle.kademeName} – ${grade}`, order: 0, status: "DRAFT" },
      });
      const subject = await prisma.subject.upsert({
        where: { levelId_slug: { levelId: level.id, slug: `${bundle.ders.slug}-${bundle.sinif.id}` } },
        update: { name: `${bundle.ders.name} (${grade})` },
        create: { levelId: level.id, slug: `${bundle.ders.slug}-${bundle.sinif.id}`, name: `${bundle.ders.name} (${grade})`, status: "DRAFT" },
      });
      for (let unitIndex = 0; unitIndex < bundle.units.length; unitIndex += 1) {
        const unitData = bundle.units[unitIndex];
        const unit = await prisma.unit.upsert({
          where: { subjectId_order: { subjectId: subject.id, order: unitIndex + 1 } },
          update: { title: unitData.title },
          create: { subjectId: subject.id, order: unitIndex + 1, title: unitData.title, status: "DRAFT" },
        });
        for (let topicIndex = 0; topicIndex < unitData.topics.length; topicIndex += 1) {
          await prisma.topic.upsert({
            where: { unitId_order: { unitId: unit.id, order: topicIndex + 1 } },
            update: { title: unitData.topics[topicIndex] },
            create: { unitId: unit.id, order: topicIndex + 1, title: unitData.topics[topicIndex], status: "DRAFT" },
          });
        }
        for (let outcomeIndex = 0; outcomeIndex < unitData.outcomes.length; outcomeIndex += 1) {
          const outcome = unitData.outcomes[outcomeIndex];
          const externalKey = `${bundle.ders.slug}:${bundle.sinif.id}:${unitIndex + 1}:${outcomeIndex + 1}`;
          await prisma.outcome.upsert({
            where: { externalKey },
            update: { unitId: unit.id, code: outcome.code, description: outcome.description },
            create: { externalKey, subjectId: subject.id, unitId: unit.id, code: outcome.code, description: outcome.description, status: "DRAFT" },
          });
        }
      }
    } catch (error) {
      errors.push(`${path.relative(DATA_DIR, file)}: ${error instanceof Error ? error.message : String(error)}`);
    }
    processed += 1;
    if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { processed } }).catch(() => undefined);
    if (processed % 10 === 0) console.log(`ilerleme ${processed}/${files.length}`);
  }

  const summary = { system: system.name, files: files.length, errors, finishedAt: new Date().toISOString() };
  const summaryText = JSON.stringify(summary, null, 2);
  await writeFile(path.join(DATA_DIR, "import-summary.json"), summaryText).catch(async () => {
    await writeFile(path.join(os.tmpdir(), "tymm-import-summary.json"), summaryText).catch(() => undefined);
  });
  if (jobId) await prisma.tymmSyncJob.update({
    where: { id: jobId },
    data: { status: errors.length ? "FAILED" : "DONE", finishedAt: new Date(), message: errors.length ? errors.slice(0, 10).join("\n") : "Tamamlandı" },
  }).catch(() => undefined);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(async (error) => {
  console.error(error);
  const jobId = process.argv[2];
  if (jobId) {
    await prisma.tymmSyncJob.update({
      where: { id: jobId },
      data: { status: "FAILED", finishedAt: new Date(), message: error instanceof Error ? error.message : String(error) },
    }).catch(() => undefined);
  }
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
