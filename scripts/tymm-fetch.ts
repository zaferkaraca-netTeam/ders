import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://tymm.meb.gov.tr";
const OUT_DIR = path.resolve("data/tymm");
const CACHE_DIR = path.join(OUT_DIR, ".cache");
const DELAY_MS = 2_000;
const MAX_CONSECUTIVE_ERRORS = 5;
const KADEMELER: Record<string, string> = {
  "temel-egitim": "Temel Eğitim",
  "ortaogretim": "Ortaöğretim",
  "anadolu-imam-hatip-liseleri": "Anadolu İmam Hatip Liseleri",
  "spor-ortaokullari": "Spor Ortaokulları",
  "muzik-okullari": "Müzik Okulları",
};

type Args = { kademe?: string; ders?: string; sinif?: string };

function parseArgs(): Args {
  const args: Args = {};
  for (let i = 0; i < process.argv.length; i += 1) {
    const key = process.argv[i];
    if (key === "--kademe") args.kademe = process.argv[++i];
    if (key === "--ders") args.ders = process.argv[++i];
    if (key === "--sinif") args.sinif = process.argv[++i];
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

async function fetchPage(url: string, cacheExt = "html"): Promise<FetchResult> {
  await mkdir(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${cacheName(url)}.${cacheExt}`);
  try {
    return { body: await readFile(cacheFile, "utf8"), fromCache: true };
  } catch {}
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

function parseUnit(html: string) {
  const titleMatch = html.match(/<h1[^>]*class="[^"]*unite-detail__title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
    || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const introMatch = html.match(/<div[^>]*class="[^"]*unite-detail__intro[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  const rows: { title: string; content: string }[] = [];
  const rowRe = /<div class="row[^"]*">[\s\S]*?<div class="col-md-3[^"]*title[^"]*">([\s\S]*?)<\/div>[\s\S]*?<div class="col-md-9[^"]*content[^"]*">([\s\S]*?)<\/div>/gi;
  for (const match of html.matchAll(rowRe)) rows.push({ title: text(match[1]), content: match[2] });
  const frameworkMatch = html.match(/İçerik Çerçevesi[\s\S]{0,180}?<div class="col-md-9[^"]*content">([\s\S]*?)<\/div>/i);
  const framework = frameworkMatch?.[1] || rows.find((row) => row.title.toLowerCase().includes("içerik çerçevesi"))?.content || "";
  const outcomesRow = rows.find((row) => row.title.toLowerCase().includes("öğrenme çıktıları"))?.content || "";
  const topics = text(framework).split(/,|;/).map((item) => item.trim()).filter(Boolean);
  const outcomes: { code: string; description: string; processComponents: string[] }[] = [];
  let current: typeof outcomes[number] | null = null;
  for (const paragraph of outcomesRow.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const paragraphText = text(paragraph[1]);
    const strong = paragraph[1].match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
    if (!paragraphText) continue;
    if (/^[a-zçğıöşü]\)/i.test(paragraphText)) {
      if (current) current.processComponents.push(paragraphText);
      continue;
    }
    const strongText = strong ? text(strong[1]) : paragraphText;
    const codeMatch = strongText.match(/^([A-ZÇĞİÖŞÜ]{2,}[0-9.]*)[.\s]+(.+)$/);
    if (!codeMatch) continue;
    current = { code: codeMatch[1].replace(/\.$/, ""), description: codeMatch[2].trim(), processComponents: [] };
    outcomes.push(current);
  }
  return { title: titleMatch ? text(titleMatch[1]) : "", intro: introMatch ? text(introMatch[1]) : "", topics, outcomes };
}

async function fetchCatalog(kademeSlug: string) {
  const items: { id: string; name: string; slug: string }[] = [];
  let page = 1;
  let seed: string | null = null;
  let hasMore = true;
  while (hasMore) {
    const url = `${BASE}/Ders/GetProgramList?page=${page}&kademe=${encodeURIComponent(kademeSlug)}${seed ? `&seed=${encodeURIComponent(seed)}` : ""}`;
    const { body } = await fetchPage(url, "json");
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
    if (!KADEMELER[kademeSlug]) {
      summary.ayrıştırılamayanlar.push(`Bilinmeyen kademe: ${kademeSlug}`);
      continue;
    }
    summary.kademeler += 1;
    const catalog = await fetchCatalog(kademeSlug);
    for (const course of catalog) {
      if (args.ders && course.slug !== args.ders) continue;
      summary.dersler += 1;
      const courseUrl = `${BASE}/ogretim-programlari/ders/${course.slug}`;
      try {
        const coursePage = await fetchPage(courseUrl);
        consecutiveErrors = 0;
        const classIds = parseCourseClasses(coursePage.body, course.slug).filter((id) => !args.sinif || id === args.sinif);
        for (const sinifId of classIds) {
          summary.siniflar += 1;
          const classUrl = `${BASE}/ogretim-programlari/${course.slug}/${sinifId}`;
          const classPage = await fetchPage(classUrl);
          const classTitleMatch = classPage.body.match(/<h1[^>]*class="[^"]*(?:unite-page-header__title|sinif-page-header__title)[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
            || classPage.body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
          const themes = parseThemes(classPage.body);
          const units = [];
          for (const theme of themes) {
            summary.temalar += 1;
            const unitUrl = `${BASE}/${course.slug}/unite/${theme.id}`;
            try {
              const unitPage = await fetchPage(unitUrl);
              const unit = parseUnit(unitPage.body);
              units.push({ id: theme.id, ...unit });
              summary.konular += unit.topics.length;
              summary.ogrenmeCiktilari += unit.outcomes.length;
              summary.surecBilesenleri += unit.outcomes.reduce((sum, outcome) => sum + outcome.processComponents.length, 0);
            } catch {
              summary.eksikSayfalar.push(unitUrl);
            }
          }
          const output = {
            kademe: kademeSlug,
            kademeName: KADEMELER[kademeSlug],
            ders: { id: course.id, slug: course.slug, name: course.name },
            sinif: { id: sinifId, name: classTitleMatch ? text(classTitleMatch[1]) : sinifId },
            sourceUrl: classUrl,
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
