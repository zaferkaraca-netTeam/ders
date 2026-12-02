import { PrismaClient } from "@prisma/client";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const SYSTEM_NAME = "Türkiye – MEB (Maarif Modeli)";
const DATA_DIR = path.resolve("data/tymm");

async function files(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === ".cache" || entry.name === "summary.json" || entry.name === "import-summary.json") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await files(full));
    else if (entry.name.endsWith(".json")) out.push(full);
  }
  return out;
}

async function main() {
  let subjects = 0;
  let units = 0;
  for (const file of await files(DATA_DIR)) {
    const data = JSON.parse(await readFile(file, "utf8"));
    if (data.eksik) continue;
    const subject = await prisma.subject.findFirst({
      where: { slug: `${data.ders.slug}-${data.sinif.id}`, level: { educationSystem: { name: SYSTEM_NAME } } },
      select: { id: true },
    });
    if (!subject) continue;
    await prisma.subject.update({
      where: { id: subject.id },
      data: { sourceSlug: data.ders.slug, sourceClassId: data.sinif.id },
    });
    subjects += 1;
    const existing = await prisma.unit.findMany({ where: { subjectId: subject.id }, orderBy: { order: "asc" } });
    for (let i = 0; i < data.units.length; i += 1) {
      const unit = existing[i];
      if (!unit) continue;
      await prisma.unit.update({ where: { id: unit.id }, data: { sourceId: data.units[i].sourceId } });
      units += 1;
    }
  }
  console.log(JSON.stringify({ subjects, units, finishedAt: new Date().toISOString() }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
