import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.resolve("data/tymm");

type Bundle = {
  kademe: string;
  kademeName: string;
  ders: { slug: string; name: string };
  sinif: { id: string; name: string; number: number };
  eksik?: boolean;
  units: {
    sourceId: string;
    title: string;
    topics: string[];
    outcomes: { code: string; description: string; processComponents: { letter: string; description: string }[] }[];
    lessonHours: number | null;
  }[];
};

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
  const bundles: Bundle[] = [];
  for (const file of await jsonFiles(DATA_DIR)) bundles.push(JSON.parse(await readFile(file, "utf8")) as Bundle);
  const courses = new Map<string, { kademe: string; slug: string; name: string; classes: number; themes: number; topics: number; outcomes: number; components: number }>();
  const zeroOutcomeThemes: { course: string; sinif: string; sourceId: string; title: string }[] = [];
  const duplicateCodes: { course: string; sinif: string; sourceId: string; code: string; count: number }[] = [];
  const missingCodes: { course: string; sinif: string; sourceId: string; title: string }[] = [];
  for (const bundle of bundles) {
    if (bundle.eksik) continue;
    const key = `${bundle.kademe}/${bundle.ders.slug}`;
    const row = courses.get(key) || { kademe: bundle.kademe, slug: bundle.ders.slug, name: bundle.ders.name, classes: 0, themes: 0, topics: 0, outcomes: 0, components: 0 };
    row.classes += 1;
    for (const unit of bundle.units) {
      row.themes += 1;
      row.topics += unit.topics.length;
      row.outcomes += unit.outcomes.length;
      row.components += unit.outcomes.reduce((sum, outcome) => sum + outcome.processComponents.length, 0);
      if (unit.outcomes.length === 0) zeroOutcomeThemes.push({ course: bundle.ders.slug, sinif: bundle.sinif.id, sourceId: unit.sourceId, title: unit.title });
      const seen = new Map<string, number>();
      for (const outcome of unit.outcomes) {
        seen.set(outcome.code, (seen.get(outcome.code) || 0) + 1);
        if (!outcome.code) missingCodes.push({ course: bundle.ders.slug, sinif: bundle.sinif.id, sourceId: unit.sourceId, title: unit.title });
      }
      for (const [code, count] of seen) if (count > 1) duplicateCodes.push({ course: bundle.ders.slug, sinif: bundle.sinif.id, sourceId: unit.sourceId, code, count });
    }
    courses.set(key, row);
  }
  const rows = [...courses.values()].sort((a, b) => a.kademe.localeCompare(b.kademe, "tr") || a.name.localeCompare(b.name, "tr"));
  const sample = bundles.find((bundle) => bundle.ders.slug === "ilkokul-matematik-dersi" && bundle.sinif.id === "2");
  const sampleUnit = sample?.units.find((unit) => unit.sourceId === "45");
  const sampleReport = sampleUnit ? {
    lessonHours: sampleUnit.lessonHours,
    outcomes: sampleUnit.outcomes.length,
    components: sampleUnit.outcomes.reduce((sum, outcome) => sum + outcome.processComponents.length, 0),
    expected: { lessonHours: 57, outcomes: 7, components: 11 },
  } : null;
  const report = { generatedAt: new Date().toISOString(), courseCount: rows.length, courses: rows, zeroOutcomeThemes, duplicateCodes, missingCodes, sample: sampleReport };
  await writeFile(path.join(DATA_DIR, "verify-report.json"), JSON.stringify(report, null, 2));
  console.log("| Kademe | Ders | Sınıf | Tema | Konu | Kazanım | Süreç |");
  console.log("|---|---|---:|---:|---:|---:|---:|");
  for (const row of rows) console.log(`| ${row.kademe} | ${row.name} | ${row.classes} | ${row.themes} | ${row.topics} | ${row.outcomes} | ${row.components} |`);
  console.log(JSON.stringify({ sample: sampleReport, zeroOutcomeThemes: zeroOutcomeThemes.length, duplicateCodes: duplicateCodes.length, missingCodes: missingCodes.length }, null, 2));
  if (zeroOutcomeThemes.length || duplicateCodes.length || missingCodes.length) process.exitCode = 2;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
