import { PrismaClient } from "@prisma/client";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const SYSTEM_NAME = "Türkiye – MEB (Maarif Modeli)";
const DATA_DIR = path.resolve("data/tymm");

type Bundle = {
  kademeName: string;
  kademeOrder: number;
  ders: { slug: string; name: string };
  sinif: { id: string; name: string; number: number };
  eksik?: boolean;
  units: {
    sourceId: string;
    title: string;
    topics: string[];
    outcomes: { code: string; description: string; processComponents: { letter: string; description: string }[]; codeGenerated?: boolean; externalKey?: string; note?: string }[];
    lessonHours: number | null;
    keyConcepts: string[];
    generalizations: string[];
    skillCodes: string[];
    evidenceTypes: string[];
    sourceUrl: string;
  }[];
};

function normalizeTitle(value: string): string {
  return value.toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

async function jsonFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === ".cache" || entry.name === "summary.json" || entry.name === "import-summary.json" || entry.name === "verify-report.json") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await jsonFiles(full));
    else if (entry.name.endsWith(".json")) out.push(full);
  }
  return out;
}

async function main() {
  const jobId = process.argv[2];
  if (!jobId) throw new Error("Job id gerekli");
  await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { status: "RUNNING", startedAt: new Date(), message: "Fark hesaplanıyor" } });
  const files = await jsonFiles(DATA_DIR);
  await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { total: files.length, processed: 0 } });
  const system = await prisma.educationSystem.findUnique({ where: { name: SYSTEM_NAME } });
  if (!system) throw new Error("MEB eğitim sistemi bulunamadı");

  async function change(changeType: string, entityType: string, entityKey: string, payload?: unknown) {
    await prisma.tymmChange.create({ data: { jobId, changeType, entityType, entityKey, payload: payload as never } });
  }

  let processed = 0;
  for (const file of files) {
    const bundle = JSON.parse(await readFile(file, "utf8")) as Bundle;
    processed += 1;
    if (bundle.eksik) {
      await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { processed } });
      continue;
    }
    const subject = await prisma.subject.findFirst({
      where: { sourceSlug: bundle.ders.slug, sourceClassId: bundle.sinif.id, level: { educationSystemId: system.id } },
      include: { units: { include: { topics: true, outcomes: true } } },
    });
    if (!subject) {
      await change("NEW", "Subject", `${bundle.ders.slug}:${bundle.sinif.id}`, { name: bundle.ders.name });
      await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { processed } });
      continue;
    }
    const unitsBySource = new Map(subject.units.filter((unit) => unit.sourceId).map((unit) => [unit.sourceId!, unit]));
    const seenUnitIds = new Set<string>();
    for (let unitIndex = 0; unitIndex < bundle.units.length; unitIndex += 1) {
      const unitData = bundle.units[unitIndex];
      const unit = unitsBySource.get(unitData.sourceId);
      if (!unit) {
        await change("NEW", "Unit", `${subject.id}:${unitData.sourceId}`, { title: unitData.title });
        for (const topic of unitData.topics) await change("NEW", "Topic", `${subject.id}:${unitData.sourceId}:${normalizeTitle(topic)}`);
        for (const outcome of unitData.outcomes) await change("NEW", "Outcome", `${bundle.ders.slug}:${bundle.sinif.id}:${unitData.sourceId}:${outcome.code}`);
        continue;
      }
      seenUnitIds.add(unit.id);
      if (unit.title !== unitData.title || unit.order !== unitIndex + 1) {
        await change("UPDATED", "Unit", unit.id, { title: unitData.title, order: unitIndex + 1 });
      }
      const topicsByTitle = new Map(unit.topics.map((topic) => [normalizeTitle(topic.title), topic]));
      const seenTopicIds = new Set<string>();
      const seenTopicTitles = new Set<string>();
      for (let topicIndex = 0; topicIndex < unitData.topics.length; topicIndex += 1) {
        const title = unitData.topics[topicIndex];
        const normalized = normalizeTitle(title);
        if (seenTopicTitles.has(normalized)) continue;
        seenTopicTitles.add(normalized);
        const topic = topicsByTitle.get(normalized);
        if (!topic) {
          await change("NEW", "Topic", `${unit.id}:${normalized}`, { title });
        } else {
          seenTopicIds.add(topic.id);
          if (topic.title !== title || topic.order !== topicIndex + 1) await change("UPDATED", "Topic", topic.id, { title, order: topicIndex + 1 });
        }
      }
      for (const topic of unit.topics) if (!seenTopicIds.has(topic.id) && !seenTopicTitles.has(normalizeTitle(topic.title))) {
        await change("REMOVED", "Topic", topic.id, { id: topic.id });
      }
      const outcomesByKey = new Map(unit.outcomes.filter((outcome) => outcome.externalKey).map((outcome) => [outcome.externalKey!, outcome]));
      const seenOutcomeIds = new Set<string>();
      const expectedKeys = new Set<string>();
      for (const outcome of unitData.outcomes) {
        const key = outcome.externalKey || `${bundle.ders.slug}:${bundle.sinif.id}:${unitData.sourceId}:${outcome.code}`;
        expectedKeys.add(key);
        const existing = outcomesByKey.get(key);
        if (!existing) {
          await change("NEW", "Outcome", key, { code: outcome.code });
        } else {
          seenOutcomeIds.add(existing.id);
          if (existing.description !== outcome.description || existing.code !== outcome.code) await change("UPDATED", "Outcome", key, { code: outcome.code });
        }
      }
      for (const outcome of unit.outcomes) if (outcome.externalKey && !expectedKeys.has(outcome.externalKey)) {
        await change("REMOVED", "Outcome", outcome.externalKey, { id: outcome.id });
      }
    }
    for (const unit of subject.units) if (unit.sourceId && !seenUnitIds.has(unit.id)) {
      await change("REMOVED", "Unit", unit.id, { id: unit.id });
    }
    await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { processed } });
  }

  const counts = await prisma.tymmChange.groupBy({ by: ["changeType"], where: { jobId }, _count: { _all: true } });
  await prisma.tymmSyncJob.update({
    where: { id: jobId },
    data: { status: "DONE", finishedAt: new Date(), message: counts.map((item) => `${item.changeType}:${item._count._all}`).join(" ") || "Fark yok" },
  });
  console.log(JSON.stringify({ jobId, counts }, null, 2));
}

main().catch(async (error) => {
  const jobId = process.argv[2];
  if (jobId) await prisma.tymmSyncJob.update({ where: { id: jobId }, data: { status: "FAILED", finishedAt: new Date(), message: error instanceof Error ? error.message : String(error) } }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
