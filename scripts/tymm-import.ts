import { PrismaClient } from "@prisma/client";
import { readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const prisma = new PrismaClient();
const SYSTEM_NAME = "Türkiye – MEB (Maarif Modeli)";
const DATA_DIR = path.resolve("data/tymm");

type ProcessComponent = { letter: string; description: string };
type Bundle = {
  kademe: string;
  kademeName: string;
  kademeOrder: number;
  ders: { slug: string; name: string };
  sinif: { id: string; name: string; number: number };
  sourceUrl: string;
  eksik?: boolean;
  units: {
    sourceId: string;
    title: string;
    topics: string[];
    outcomes: { code: string; description: string; processComponents: ProcessComponent[]; codeGenerated?: boolean; externalKey?: string; note?: string }[];
    noOutcomeSection?: boolean;
    lessonHours: number | null;
    keyConcepts: string[];
    generalizations: string[];
    skillCodes: string[];
    evidenceTypes: string[];
    sourceUrl: string;
  }[];
};

function gradeLabel(name: string, id: string, number: number): string {
  if (number > 0) return `${number}. Sınıf`;
  const match = name.match(/(\d+)\.\s*S[ıi]n[ıi]f/i);
  return match ? `${match[1]}. Sınıf` : name.replace(/^.*?\s(?:Dersi\s*)?/i, "").trim() || id;
}

function normalizeTitle(value: string): string {
  return value.toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

async function jsonFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === ".cache" || entry.name === "summary.json" || entry.name === "import-summary.json" || entry.name === "verify-report.json") continue;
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
  let skippedMissing = 0;
  const errors: string[] = [];
  for (const file of files) {
    let bundle: Bundle | null = null;
    try {
      bundle = JSON.parse(await readFile(file, "utf8")) as Bundle;
      if (!bundle?.kademe || !bundle?.ders?.slug || !bundle?.sinif?.id) throw new Error("Eksik alan");
      if (bundle.eksik) {
        skippedMissing += 1;
        processed += 1;
        if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { processed } }).catch(() => undefined);
        continue;
      }
      const grade = gradeLabel(bundle.sinif.name, bundle.sinif.id, bundle.sinif.number || 0);
      const level = await prisma.level.upsert({
        where: { educationSystemId_name: { educationSystemId: system.id, name: `${bundle.kademeName} – ${grade}` } },
        update: { order: (bundle.kademeOrder || 0) * 100 + (bundle.sinif.number || 0) },
        create: {
          educationSystemId: system.id,
          name: `${bundle.kademeName} – ${grade}`,
          order: (bundle.kademeOrder || 0) * 100 + (bundle.sinif.number || 0),
          status: "DRAFT",
        },
      });
      const subject = await prisma.subject.upsert({
        where: { levelId_slug: { levelId: level.id, slug: `${bundle.ders.slug}-${bundle.sinif.id}` } },
        update: { name: `${bundle.ders.name} (${grade})`, sourceSlug: bundle.ders.slug, sourceClassId: bundle.sinif.id },
        create: {
          levelId: level.id,
          slug: `${bundle.ders.slug}-${bundle.sinif.id}`,
          name: `${bundle.ders.name} (${grade})`,
          sourceSlug: bundle.ders.slug,
          sourceClassId: bundle.sinif.id,
          status: "DRAFT",
        },
      });
      for (let unitIndex = 0; unitIndex < bundle.units.length; unitIndex += 1) {
        const unitData = bundle.units[unitIndex];
        const unitStatus = unitData.noOutcomeSection ? "ARCHIVED" : "DRAFT";
        const unit = await prisma.unit.upsert({
          where: { subjectId_sourceId: { subjectId: subject.id, sourceId: unitData.sourceId } },
          update: {
            title: unitData.title,
            order: unitIndex + 1,
            ...(unitData.noOutcomeSection ? { status: "ARCHIVED" } : {}),
            lessonHours: unitData.lessonHours,
            keyConcepts: unitData.keyConcepts,
            generalizations: unitData.generalizations,
            skillCodes: unitData.skillCodes,
            evidenceTypes: unitData.evidenceTypes,
            sourceUrl: unitData.sourceUrl,
          },
          create: {
            subjectId: subject.id,
            sourceId: unitData.sourceId,
            title: unitData.title,
            order: unitIndex + 1,
            lessonHours: unitData.lessonHours,
            keyConcepts: unitData.keyConcepts,
            generalizations: unitData.generalizations,
            skillCodes: unitData.skillCodes,
            evidenceTypes: unitData.evidenceTypes,
            sourceUrl: unitData.sourceUrl,
            status: unitStatus,
          },
        });

        const topics = await prisma.topic.findMany({ where: { unitId: unit.id }, orderBy: { order: "asc" } });
        const topicByTitle = new Map(topics.map((topic) => [normalizeTitle(topic.title), topic]));
        const seenTopicTitles = new Set<string>();
        for (let topicIndex = 0; topicIndex < unitData.topics.length; topicIndex += 1) {
          const title = unitData.topics[topicIndex];
          const normalized = normalizeTitle(title);
          if (seenTopicTitles.has(normalized)) continue;
          seenTopicTitles.add(normalized);
          const existing = topicByTitle.get(normalized);
          if (existing) {
            await prisma.topic.update({ where: { id: existing.id }, data: { title, order: topicIndex + 1 } });
          } else {
            const created = await prisma.topic.create({ data: { unitId: unit.id, title, order: topicIndex + 1, status: "DRAFT" } });
            topicByTitle.set(normalized, created);
          }
        }

        for (let outcomeIndex = 0; outcomeIndex < unitData.outcomes.length; outcomeIndex += 1) {
          const outcome = unitData.outcomes[outcomeIndex];
          const externalKey = outcome.externalKey || `${bundle.ders.slug}:${bundle.sinif.id}:${unitData.sourceId}:${outcome.code}`;
          const saved = await prisma.outcome.upsert({
            where: { externalKey },
            update: { unitId: unit.id, code: outcome.code, description: outcome.description, note: outcome.note || null },
            create: { externalKey, subjectId: subject.id, unitId: unit.id, code: outcome.code, description: outcome.description, note: outcome.note || null, status: "DRAFT" },
          });
          await prisma.outcomeComponent.deleteMany({
            where: { outcomeId: saved.id, letter: { notIn: outcome.processComponents.map((component) => component.letter) } },
          });
          for (let componentIndex = 0; componentIndex < outcome.processComponents.length; componentIndex += 1) {
            const component = outcome.processComponents[componentIndex];
            await prisma.outcomeComponent.upsert({
              where: { outcomeId_letter: { outcomeId: saved.id, letter: component.letter } },
              update: { description: component.description, order: componentIndex + 1 },
              create: { outcomeId: saved.id, letter: component.letter, description: component.description, order: componentIndex + 1 },
            });
          }
        }
      }
    } catch (error) {
      errors.push(`${path.relative(DATA_DIR, file)}: ${error instanceof Error ? error.message : String(error)}`);
    }
    processed += 1;
    if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { processed } }).catch(() => undefined);
    if (processed % 10 === 0) console.log(`ilerleme ${processed}/${files.length}`);
  }

  const summary = { system: system.name, files: files.length, skippedMissing, errors, finishedAt: new Date().toISOString() };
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
