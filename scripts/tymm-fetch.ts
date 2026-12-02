import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://tymm.meb.gov.tr";
const OUT_DIR = path.resolve("data/tymm");
const CACHE_DIR = path.join(OUT_DIR, ".cache");
const DELAY_MS = 2_000;
const MAX_CONSECUTIVE_ERRORS = 5;
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const KADEMELER: Record<string, { name: string; order: number }> = {
  "temel-egitim": { name: "Temel Eğitim", order: 1 },
  "ortaogretim": { name: "Ortaöğretim", order: 2 },
  "anadolu-imam-hatip-liseleri": { name: "Anadolu İmam Hatip Liseleri", order: 3 },
  "spor-ortaokullari": { name: "Spor Ortaokulları", order: 4 },
  "muzik-okullari": { name: "Müzik Okulları", order: 5 },
};

type Args = { kademe?: string; ders?: string; sinif?: string; yenile?: boolean };
type ProcessComponent = { letter: string; description: string };
type ParsedOutcome = { code: string; description: string; processComponents: ProcessComponent[] };

function parseArgs(): Args {
  const args: Args = {};
  for (let i = 0; i < process.argv.length; i += 1) {
    const key = process.argv[i];
    if (key === "--kademe") args.kademe = process.argv[++i];
    if (key === "--ders") args.ders = process.argv[++i];
    if (key === "--sinif") args.sinif = process.argv[++i];
    if (key === "--yenile") args.yenile = true;
  }
  return args;
}

const cacheName = (url: string) => createHash("sha256").update(url).digest("hex");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function decode(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function text(html: string): string {
  return decode(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}

type FetchResult = { body: string; fromCache: boolean };

async function fetchPage(url: string, cacheExt = "html", force = false): Promise<FetchResult> {
  await mkdir(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${cacheName(url)}.${cacheExt}`);
  if (!force) {
    try {
      const info = await stat(cacheFile);
      if (Date.now() - info.mtimeMs <= CACHE_MAX_AGE_MS) {
        return { body: await readFile(cacheFile, "utf8"), fromCache: true };
      }
    } catch {}
  }
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; SinifArkadasimCatalog/1.0)" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.text();
      await writeFile(cacheFile, body);
      await sleep(DELAY_MS);
      return { body, fromCache: false };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(2_000 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function extractLinks(html: string, pattern: RegExp): string[] {
  const out = new Set<string>();
  for (const match of html.matchAll(pattern)) out.add(match[1]);
  return [...out];
}

function parseCourseClasses(html: string, slug: string) {
  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return extractLinks(html, new RegExp(`href="\\/ogretim-programlari\\/${escaped}\\/(\\d+)"`, "g"));
}

function parseThemes(html: string) {
  const themes: { id: string; title: string }[] = [];
  const re = /<a[^>]+href="\/[^"]+\/unite\/(\d+)"[\s\S]*?<h4[^>]*>([\s\S]*?)<\/h4>/gi;
  for (const match of html.matchAll(re)) {
    const title = text(match[2]);
    if (title) themes.push({ id: match[1], title });
  }
  return themes;
}

function parseRows(html: string) {
  const rows: { title: string; content: string }[] = [];
  const rowRe = /<div class="row[^"]*">[\s\S]*?<div class="col-md-3[^"]*title[^"]*">([\s\S]*?)<\/div>[\s\S]*?<div class="col-md-9[^"]*content[^"]*">([\s\S]*?)<\/div>/gi;
  for (const match of html.matchAll(rowRe)) rows.push({ title: text(match[1]), content: match[2] });
  return rows;
}

function listItems(html: string): string[] {
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((match) => text(match[1])).filter(Boolean);
  if (items.length > 0) return items;
  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((match) => text(match[1])).filter(Boolean);
  if (paragraphs.length > 1) return paragraphs;
  const whole = text(html);
  return whole ? [whole] : [];
}

function labeledList(html: string, label: string): string[] {
  const boundary = "(?:Genellemeler|Anahtar Kavramlar|Sembol ve Gösterimler)";
  const re = new RegExp(`<p[^>]*>\\s*${label}\\s*</p>([\\s\\S]*?)(?=<p[^>]*>\\s*${boundary}\\s*</p>|$)`, "i");
  const match = html.match(re);
  return match ? listItems(match[1]) : [];
}

function skillCodeList(rows: { title: string; content: string }[]): string[] {
  const wanted = ["alan becerileri", "kavramsal beceriler", "sosyal-duygusal", "değerler", "okuryazarlık", "beceriler arası ilişkiler"];
  const out = new Set<string>();
  for (const row of rows) {
    if (!wanted.some((item) => row.title.toLocaleLowerCase("tr-TR").includes(item))) continue;
    for (const match of text(row.content).matchAll(/\b[A-ZÇĞİÖŞÜ]{2,}[0-9]*(?:\.[0-9]+)*\.?\b/g)) {
      out.add(match[0].replace(/\.$/, ""));
    }
  }
  return [...out];
}

function parseOutcomeParagraph(paragraphHtml: string, unparsed: string[], context: string): ParsedOutcome | null {
  const strong = paragraphHtml.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
  const strongText = strong ? text(strong[1]) : "";
  const fullText = text(paragraphHtml);
  if (!fullText) return null;

  const component = fullText.match(/^([a-zçğıöşü])\)\s*([\s\S]+)$/i);
  if (component) return { code: `__component__${component[1].toLowerCase()}`, description: component[2].trim(), processComponents: [] };

  const glued = fullText.match(/^([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]*(?:\.[A-ZÇĞİÖŞÜ0-9]+)*\.[A-ZÇĞİÖŞÜ]*[0-9]+\.?)\s*([\s\S]+)$/);
  if (glued) {
    let code = glued[1].replace(/[.\s]+$/, "");
    if (/^[A-ZÇĞİÖŞÜ]{2,}$/.test(strongText) && !code.startsWith(`${strongText}.`)) code = `${strongText}.${code}`;
    let gluedDescription = glued[2].trim();
    const gluedSubCode = gluedDescription.match(/^([A-ZÇĞİÖŞÜ]{1,6})\.\s*(.*)$/);
    if (gluedSubCode && !code.endsWith(`.${gluedSubCode[1]}`)) {
      code = `${code}.${gluedSubCode[1]}`;
      gluedDescription = gluedSubCode[2].trim();
    }
    return { code, description: gluedDescription, processComponents: [] };
  }

  const tokens = fullText.split(/\s+/).filter(Boolean);
  let codeIndex = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!/[.\d]/.test(token)) continue;
    if (!/^[A-ZÇĞİÖŞÜ0-9]/.test(token)) continue;
    if (!/^[A-ZÇĞİÖŞÜ0-9][A-ZÇĞİÖŞÜ0-9._-]*$/.test(token)) continue;
    codeIndex = i;
    break;
  }
  if (codeIndex < 0) {
    unparsed.push(`${context}: ${fullText.slice(0, 200)}`);
    return null;
  }
  let code = tokens[codeIndex].replace(/[.\s]+$/, "");
  let descriptionStart = codeIndex + 1;
  if (/^[A-ZÇĞİÖŞÜ]{2,}\.$/.test(tokens[codeIndex]) && codeIndex + 1 < tokens.length && /[.\d]/.test(tokens[codeIndex + 1])) {
    code = `${tokens[codeIndex].replace(/\.$/, "")}.${tokens[codeIndex + 1]}`.replace(/[.\s]+$/, "");
    descriptionStart = codeIndex + 2;
  }
  if (/^[A-ZÇĞİÖŞÜ]{2,}$/.test(strongText) && !code.startsWith(`${strongText}.`)) code = `${strongText}.${code}`;
  let description = tokens.slice(descriptionStart).join(" ").trim();
  const subCode = description.match(/^([A-ZÇĞİÖŞÜ]{1,6})\.\s*(.*)$/);
  if (subCode && !code.endsWith(`.${subCode[1]}`)) {
    code = `${code}.${subCode[1]}`;
    description = subCode[2].trim();
  }
  if (!code) {
    unparsed.push(`${context}: ${fullText.slice(0, 200)}`);
    return null;
  }
  return { code, description, processComponents: [] };
}

function parseOutcomes(html: string, unparsed: string[], context: string): ParsedOutcome[] {
  const outcomes: ParsedOutcome[] = [];
  let current: ParsedOutcome | null = null;
  for (const paragraph of html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const parsed = parseOutcomeParagraph(paragraph[1], unparsed, context);
    if (!parsed) continue;
    if (parsed.code.startsWith("__component__")) {
      if (current) current.processComponents.push({ letter: parsed.code.replace("__component__", ""), description: parsed.description });
      continue;
    }
    current = parsed;
    outcomes.push(current);
  }
  return outcomes;
}

function parseUnit(html: string, sourceUrl: string, unparsed: string[]) {
  const titleMatch = html.match(/<h1[^>]*class="[^"]*unite-detail__title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
    || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const introMatch = html.match(/<div[^>]*class="[^"]*unite-detail__intro[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  const rows = parseRows(html);
  const findRow = (needle: string) => rows.find((row) => row.title.toLocaleLowerCase("tr-TR").includes(needle));
  const frameworkRow = findRow("içerik çerçevesi");
  const outcomesRow = findRow("öğrenme çıktıları");
  const keyRow = findRow("anahtar kavramlar");
  const evidenceRow = findRow("öğrenme kanıtları");
  const title = titleMatch ? text(titleMatch[1]) : "";
  const topics = frameworkRow ? listItems(frameworkRow.content) : [];
  const outcomes = outcomesRow ? parseOutcomes(outcomesRow.content, unparsed, title) : [];
  const lessonHoursText = findRow("ders saati")?.content || "";
  const hours = Number.parseInt(text(lessonHoursText), 10);
  return {
    title,
    intro: introMatch ? text(introMatch[1]) : "",
    topics,
    outcomes,
    lessonHours: Number.isFinite(hours) ? hours : null,
    keyConcepts: keyRow ? labeledList(keyRow.content, "Anahtar Kavramlar") : [],
    generalizations: keyRow ? labeledList(keyRow.content, "Genellemeler") : [],
    skillCodes: skillCodeList(rows),
    evidenceTypes: evidenceRow ? listItems(evidenceRow.content) : [],
    sourceUrl,
  };
}

async function fetchCatalog(kademeSlug: string, force: boolean) {
  const items: { id: string; name: string; slug: string }[] = [];
  let page = 1;
  let seed: string | null = null;
  let hasMore = true;
  while (hasMore) {
    const url = `${BASE}/Ders/GetProgramList?page=${page}&kademe=${encodeURIComponent(kademeSlug)}${seed ? `&seed=${encodeURIComponent(seed)}` : ""}`;
    const { body } = await fetchPage(url, "json", force);
    const data = JSON.parse(body) as { items?: { id: number; dersAdi: string; url: string }[]; seed?: string | number; hasMore?: boolean };
    for (const item of data.items || []) items.push({ id: String(item.id), name: item.dersAdi, slug: item.url });
    seed = data.seed == null ? seed : String(data.seed);
    hasMore = Boolean(data.hasMore);
    page += 1;
  }
  return items;
}

async function main() {
  const args = parseArgs();
  const summary = {
    startedAt: new Date().toISOString(),
    args,
    kademeler: 0,
    dersler: 0,
    siniflar: 0,
    temalar: 0,
    konular: 0,
    ogrenmeCiktilari: 0,
    surecBilesenleri: 0,
    eksikSayfalar: [] as string[],
    ayrıştırılamayanlar: [] as string[],
    finishedAt: null as string | null,
  };
  const kademeSlugs = args.kademe ? [args.kademe] : Object.keys(KADEMELER);
  await mkdir(OUT_DIR, { recursive: true });
  let consecutiveErrors = 0;

  for (const kademeSlug of kademeSlugs) {
    const kademe = KADEMELER[kademeSlug];
    if (!kademe) {
      summary.ayrıştırılamayanlar.push(`Bilinmeyen kademe: ${kademeSlug}`);
      continue;
    }
    summary.kademeler += 1;
    const catalog = await fetchCatalog(kademeSlug, Boolean(args.yenile));
    for (const course of catalog) {
      if (args.ders && course.slug !== args.ders) continue;
      summary.dersler += 1;
      const courseUrl = `${BASE}/ogretim-programlari/ders/${course.slug}`;
      try {
        const coursePage = await fetchPage(courseUrl, "html", Boolean(args.yenile));
        consecutiveErrors = 0;
        const classIds = parseCourseClasses(coursePage.body, course.slug).filter((id) => !args.sinif || id === args.sinif);
        for (const sinifId of classIds) {
          summary.siniflar += 1;
          const classUrl = `${BASE}/ogretim-programlari/${course.slug}/${sinifId}`;
          const classPage = await fetchPage(classUrl, "html", Boolean(args.yenile));
          const classTitleMatch = classPage.body.match(/<h1[^>]*class="[^"]*(?:unite-page-header__title|sinif-page-header__title)[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
            || classPage.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
          const classTitle = classTitleMatch ? text(classTitleMatch[1]) : sinifId;
          const themes = parseThemes(classPage.body);
          const units = [];
          const missingThemes: string[] = [];
          for (const theme of themes) {
            summary.temalar += 1;
            const unitUrl = `${BASE}/${course.slug}/unite/${theme.id}`;
            try {
              const unitPage = await fetchPage(unitUrl, "html", Boolean(args.yenile));
              const unit = parseUnit(unitPage.body, unitUrl, summary.ayrıştırılamayanlar);
              units.push({ sourceId: theme.id, ...unit });
              summary.konular += unit.topics.length;
              summary.ogrenmeCiktilari += unit.outcomes.length;
              summary.surecBilesenleri += unit.outcomes.reduce((sum, outcome) => sum + outcome.processComponents.length, 0);
            } catch {
              missingThemes.push(theme.id);
              summary.eksikSayfalar.push(unitUrl);
            }
          }
          const gradeMatch = classTitle.match(/(\d+)\.\s*S[ıi]n[ıi]f/i);
          const output = {
            kademe: kademeSlug,
            kademeName: kademe.name,
            kademeOrder: kademe.order,
            ders: { id: course.id, slug: course.slug, name: course.name },
            sinif: { id: sinifId, name: classTitle, number: gradeMatch ? Number(gradeMatch[1]) : 0 },
            sourceUrl: classUrl,
            eksik: missingThemes.length > 0,
            missingThemes,
            units,
            fetchedAt: new Date().toISOString(),
          };
          const outputDir = path.join(OUT_DIR, kademeSlug, course.slug);
          await mkdir(outputDir, { recursive: true });
          await writeFile(path.join(outputDir, `${sinifId}.json`), JSON.stringify(output, null, 2));
        }
      } catch (error) {
        consecutiveErrors += 1;
        summary.eksikSayfalar.push(courseUrl);
        summary.ayrıştırılamayanlar.push(`${courseUrl}: ${error instanceof Error ? error.message : String(error)}`);
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          summary.ayrıştırılamayanlar.push("Ard arda 5 hata: tarama durduruldu.");
          break;
        }
      }
    }
    if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) break;
  }

  summary.finishedAt = new Date().toISOString();
  await writeFile(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
