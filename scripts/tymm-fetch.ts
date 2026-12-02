import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .flatMap((match) => splitOutcomeSegments(match[1]));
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

type ProcessComponent = { letter: string; description: string; inferred?: boolean; syntax?: "delimited" | "single-letter-space" | "inferred" };
type ParsedOutcome = {
  code: string;
  description: string;
  processComponents: ProcessComponent[];
  codeGenerated?: boolean;
  externalKey?: string;
  note?: string;
};

type ParseMeta = {
  courseName: string;
  courseSlug: string;
  abbreviation: string;
  classNumber: string;
  themeOrder: number;
  themeId: string;
};

function normalizeForHash(value: string): string {
  return value.toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

function abbreviationFor(name: string, slug: string): string {
  const words = name
    .replace(/Dersi|Ders|ve/gi, " ")
    .split(/\s+/)
    .filter((word) => /^[A-Za-zÇĞİÖŞÜçğıöşü]/.test(word));
  const letters = words.map((word) => word.replace(/^[^A-Za-zÇĞİÖŞÜçğıöşü]+/, "")[0]).join("").toLocaleUpperCase("tr-TR");
  if (letters.length >= 2) return letters.slice(0, 4);
  const fallback = slug.replace(/[^a-z0-9]+/gi, "").slice(0, 3).toLocaleUpperCase("tr-TR");
  return fallback || "X";
}

const TURKISH_LETTERS = "abcçdefgğhıijklmnoöprsştuüvyz";

function nextLetter(letter: string): string {
  const index = TURKISH_LETTERS.indexOf(letter);
  return index >= 0 && index + 1 < TURKISH_LETTERS.length ? TURKISH_LETTERS[index + 1] : String.fromCodePoint(letter.codePointAt(0)! + 1);
}

function parseComponent(value: string, previous?: ProcessComponent): ProcessComponent | null {
  const s = value.replace(/\s+/g, " ").trim();
  if (!s) return null;
  let match = s.match(/^\(([a-zçğıöşü])\)\s*([\s\S]+)$/i);
  if (match) return { letter: match[1].toLocaleLowerCase("tr-TR"), description: match[2].trim(), syntax: "delimited" };
  match = s.match(/^([a-zçğıöşü])[\)\.\-]\s*([\s\S]+)$/i);
  if (match) return { letter: match[1].toLocaleLowerCase("tr-TR"), description: match[2].trim(), syntax: "delimited" };
  match = s.match(/^([a-zçğıöşü])\s+([A-ZÇĞİÖŞÜ][\s\S]+)$/);
  if (match && previous && match[1].toLocaleLowerCase("tr-TR") === nextLetter(previous.letter)) {
    return { letter: match[1].toLocaleLowerCase("tr-TR"), description: match[2].trim(), syntax: "single-letter-space" };
  }
  const unmarked = s.match(/^\)\s*([\s\S]+)$/);
  if (unmarked && previous) {
    return { letter: nextLetter(previous.letter), description: unmarked[1].trim(), inferred: true, syntax: "inferred" };
  }
  return null;
}

function splitEmbeddedComponents(component: ProcessComponent): ProcessComponent[] {
  const parts: ProcessComponent[] = [];
  let current = component;
  for (let guard = 0; guard < 20; guard += 1) {
    const expected = nextLetter(current.letter);
    const match = current.description.match(new RegExp(`[.!?]\\s*${expected}\\)\\s+`));
    if (!match || match.index == null) break;
    const cut = match.index + match[0].length;
    const before = current.description.slice(0, match.index + 1).trim();
    const after = current.description.slice(cut).trim();
    if (!before || !after) break;
    parts.push({ ...current, description: before });
    current = { letter: expected, description: after, syntax: "delimited" };
  }
  parts.push(current);
  return parts;
}

function addComponent(outcome: ParsedOutcome, component: ProcessComponent | null) {
  if (!component) return;
  for (const part of splitEmbeddedComponents(component)) outcome.processComponents.push(part);
}

function parseInlineComponents(value: string): { head: string; components: ProcessComponent[] } {
  const marker = /(?:^|\s)(?:\(([a-zçğıöşü])\)|([a-zçğıöşü])[\)\.\-])\s+/gi;
  const matches = [...value.matchAll(marker)];
  const first = matches.findIndex((match) => (match[1] || match[2] || "").toLocaleLowerCase("tr-TR") === "a");
  if (first < 0) return { head: value.trim(), components: [] };
  const usable = matches.slice(first);
  const head = value.slice(0, usable[0].index).trim();
  const components: ProcessComponent[] = [];
  let expectedIndex = 0;
  for (let i = 0; i < usable.length; i += 1) {
    const match = usable[i];
    const letter = (match[1] || match[2] || "").toLocaleLowerCase("tr-TR");
    if (letter !== TURKISH_LETTERS[expectedIndex]) continue;
    const start = (match.index ?? 0) + match[0].length;
    const end = i + 1 < usable.length ? usable[i + 1].index : value.length;
    const description = value.slice(start, end).trim();
    if (description) {
      components.push({ letter, description, syntax: "delimited" });
      expectedIndex += 1;
    }
  }
  return { head, components };
}

function parseOutcomeHead(value: string): { code?: string; description: string } {
  const head = value.replace(/\s+/g, " ").trim();
  if (!head) return { description: "" };
  const glued = head.match(/^([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]*(?:\.[A-ZÇĞİÖŞÜ0-9]+)*\.[A-ZÇĞİÖŞÜ]*[0-9]+\.?)\s*([\s\S]+)$/);
  if (glued) {
    let code = glued[1].replace(/[.\s]+$/, "");
    let description = glued[2].trim();
    const subCode = description.match(/^([A-ZÇĞİÖŞÜ]{1,6})\.\s*(.*)$/);
    if (subCode) {
      code = `${code}.${subCode[1]}`;
      description = subCode[2].trim();
    }
    return { code, description };
  }
  const spaced = head.match(/^([A-ZÇĞİÖŞÜ]\s*[A-ZÇĞİÖŞÜ0-9]*(?:\s*\.[A-ZÇĞİÖŞÜ0-9]+)+\.?)\s+([\s\S]+)$/);
  if (spaced) {
    let code = spaced[1].replace(/\s+/g, "").replace(/[.\s]+$/, "");
    let description = spaced[2].trim();
    const subCode = description.match(/^([A-ZÇĞİÖŞÜ]{1,6})\.\s*(.*)$/);
    if (subCode) {
      code = `${code}.${subCode[1]}`;
      description = subCode[2].trim();
    }
    return { code, description };
  }
  const tokens = head.split(/\s+/).filter(Boolean);
  let codeIndex = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!/[.\d]/.test(token)) continue;
    if (!/^[A-ZÇĞİÖŞÜ0-9]/.test(token)) continue;
    if (!/^[A-ZÇĞİÖŞÜ0-9][A-ZÇĞİÖŞÜ0-9._-]*$/.test(token)) continue;
    codeIndex = i;
    break;
  }
  if (codeIndex < 0) return { description: head };
  let code = tokens[codeIndex].replace(/[.\s]+$/, "");
  let start = codeIndex + 1;
  if (/^[A-ZÇĞİÖŞÜ]{2,}\.$/.test(tokens[codeIndex]) && codeIndex + 1 < tokens.length && /[.\d]/.test(tokens[codeIndex + 1])) {
    code = `${tokens[codeIndex].replace(/\.$/, "")}.${tokens[codeIndex + 1]}`.replace(/[.\s]+$/, "");
    start = codeIndex + 2;
  }
  let description = tokens.slice(start).join(" ").trim();
  const subCode = description.match(/^([A-ZÇĞİÖŞÜ]{1,6})\.\s*(.*)$/);
  if (subCode) {
    code = `${code}.${subCode[1]}`;
    description = subCode[2].trim();
  }
  return { code, description };
}

function isStructuralHeading(value: string): boolean {
  const s = value.replace(/\s+/g, " ").trim().toLocaleLowerCase("tr-TR");
  return /^(?:\d+\.\s*tema:\s*.*?:\s*)?(dinleme\s*\/\s*izleme|okuma|konuşma|yazma|metin tahlili.*|edebiyat atölyesi.*|matematik alanı:|hareket ve sağlık alanı:|sanat alanı:|türkçe alanı|fen alanı|sosyal alan)$/.test(s);
}

function looksLikeOutcome(value: string): boolean {
  const s = value.trim();
  if (!s) return false;
  if (/(ebilme|abilme)[.!]?$/i.test(s)) return true;
  if (/\b(können|can|students can|die schüler können)\b/i.test(s)) return true;
  return false;
}

function hasComponentMarker(value: string): boolean {
  return /(?:^|\s)(?:\([a-zçğıöşü]\)|[a-zçğıöşü][\).-])\s+/i.test(value);
}

function splitEmbeddedOutcomeCodes(value: string): string[] {
  const marker = /(?:^|\s)(?:\([a-zçğıöşü]\)|[a-zçğıöşü][\).-])\s+/gi;
  const firstMarker = marker.exec(value);
  if (!firstMarker) return [value];
  const code = /\b[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]*(?:\.[A-ZÇĞİÖŞÜ0-9]+)+\.?\s+(?=[A-ZÇĞİÖŞÜ])/g;
  const cuts: number[] = [];
  for (const match of value.matchAll(code)) {
    if ((match.index ?? 0) > (firstMarker.index ?? 0) + firstMarker[0].length) cuts.push(match.index ?? 0);
  }
  if (cuts.length === 0) return [value];
  const parts: string[] = [];
  let start = 0;
  for (const cut of cuts) {
    parts.push(value.slice(start, cut).trim());
    start = cut;
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}

function splitOutcomeSegments(html: string): string[] {
  const withBreaks = html.replace(/<br\s*\/?>/gi, "\n");
  const marked = withBreaks.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, (match, inner, offset, whole) => {
    const value = text(inner).trim();
    const looksCode = /^[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]*(?:[\s.][A-ZÇĞİÖŞÜ0-9]+)+([\s.].*)?$/.test(value);
    const before = typeof offset === "number" ? text(whole.slice(0, offset)) : "";
    return looksCode && hasComponentMarker(before) ? `\n${match}` : match;
  });
  return marked.split("\n").flatMap((segment) => splitEmbeddedOutcomeCodes(text(segment))).map((segment) => segment.trim()).filter(Boolean);
}

export function parseOutcomes(html: string, unparsed: string[], context: string, meta: ParseMeta): ParsedOutcome[] {
  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .flatMap((match) => splitOutcomeSegments(match[1]));
  const outcomes: ParsedOutcome[] = [];
  let current: ParsedOutcome | null = null;
  let generated = 0;
  for (let index = 0; index < paragraphs.length; index += 1) {
    const paragraph = paragraphs[index];
    const inline = parseInlineComponents(paragraph);
    const parsedHead = parseOutcomeHead(inline.head || paragraph);
    let code = parsedHead.code;
    const description = parsedHead.description || inline.head || paragraph;
    const components = [...inline.components];
    if (!inline.head && components.length > 0) {
      if (current) for (const component of components) addComponent(current, component);
      else unparsed.push(`${context}: ${paragraph.slice(0, 200)}`);
      continue;
    }
    if (!code && inline.components.length === 0) {
      const component = parseComponent(paragraph, current?.processComponents[current.processComponents.length - 1]);
      if (component) {
        if (current) addComponent(current, component);
        else unparsed.push(`${context}: ${paragraph.slice(0, 200)}`);
        continue;
      }
    }
    if (!code && isStructuralHeading(paragraph)) continue;
    if (!code && /^[A-ZÇĞİÖŞÜ]$/.test(paragraph)) continue;
    if (!code && looksLikeOutcome(inline.head || paragraph)) {
      const nextComponent = paragraphs[index + 1] ? parseComponent(paragraphs[index + 1], current?.processComponents[current.processComponents.length - 1]) : null;
      if (components.length > 0 || nextComponent) {
        generated += 1;
        code = `${meta.abbreviation}.${meta.classNumber}.${meta.themeOrder}.X${generated}`;
        const normalizedDescription = normalizeForHash(description);
        const hash = createHash("sha1").update(normalizedDescription).digest("hex");
        const outcome: ParsedOutcome = {
          code,
          description,
          processComponents: components,
          codeGenerated: true,
          externalKey: `${meta.courseSlug}:${meta.classNumber}:${meta.themeId}:${hash}`,
        };
        current = outcome;
        outcomes.push(outcome);
        continue;
      }
    }
    if (!code) {
      if (current) {
        current.note = [current.note, paragraph].filter(Boolean).join("\n");
      } else {
        unparsed.push(`${context}: ${paragraph.slice(0, 200)}`);
      }
      continue;
    }
    const outcome: ParsedOutcome = {
      code,
      description,
      processComponents: components,
      ...(components.length > 0 ? {} : {}),
    };
    current = outcome;
    outcomes.push(outcome);
  }
  return outcomes;
}

function dedupeOutcomes(outcomes: ParsedOutcome[]): { outcomes: ParsedOutcome[]; duplicates: number } {
  const seen = new Set<string>();
  const unique: ParsedOutcome[] = [];
  let duplicates = 0;
  for (const outcome of outcomes) {
    const key = `${outcome.code}\u0000${outcome.description}`;
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    unique.push(outcome);
  }
  const usedCodes = new Map<string, number>();
  for (const outcome of unique) {
    const baseCode = outcome.code;
    const count = (usedCodes.get(baseCode) || 0) + 1;
    usedCodes.set(baseCode, count);
    if (count > 1) {
      outcome.code = `${baseCode}-${count}`;
      outcome.codeGenerated = true;
      if (outcome.externalKey) outcome.externalKey = `${outcome.externalKey}-${count}`;
    }
  }
  return { outcomes: unique, duplicates };
}

export function parseUnit(html: string, sourceUrl: string, unparsed: string[], meta: ParseMeta) {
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
  const parsed = outcomesRow ? parseOutcomes(outcomesRow.content, unparsed, title, meta) : [];
  const deduped = dedupeOutcomes(parsed);
  const lessonHoursText = findRow("ders saati")?.content || "";
  const hours = Number.parseInt(text(lessonHoursText), 10);
  return {
    title,
    intro: introMatch ? text(introMatch[1]) : "",
    topics,
    outcomes: deduped.outcomes,
    noOutcomeSection: !outcomesRow,
    sourceDuplicates: deduped.duplicates,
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
    kaynakTekrarlari: 0,
    harfTahminleri: 0,
    notlar: 0,
    codeGenerated: 0,
    noOutcomeSections: 0,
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
          const gradeMatch = classTitle.match(/(\d+)\.\s*S[ıi]n[ıi]f/i);
          for (let themeIndex = 0; themeIndex < themes.length; themeIndex += 1) {
            const theme = themes[themeIndex];
            summary.temalar += 1;
            const unitUrl = `${BASE}/${course.slug}/unite/${theme.id}`;
            try {
              const unitPage = await fetchPage(unitUrl, "html", Boolean(args.yenile));
              const unit = parseUnit(unitPage.body, unitUrl, summary.ayrıştırılamayanlar, {
                courseName: course.name,
                courseSlug: course.slug,
                abbreviation: abbreviationFor(course.name, course.slug),
                classNumber: gradeMatch ? String(Number(gradeMatch[1])) : sinifId,
                themeOrder: themeIndex + 1,
                themeId: theme.id,
              });
              units.push({ sourceId: theme.id, ...unit });
              summary.konular += unit.topics.length;
              summary.ogrenmeCiktilari += unit.outcomes.length;
              summary.surecBilesenleri += unit.outcomes.reduce((sum, outcome) => sum + outcome.processComponents.length, 0);
              summary.kaynakTekrarlari += unit.sourceDuplicates;
              summary.harfTahminleri += unit.outcomes.reduce((sum, outcome) => sum + outcome.processComponents.filter((component) => component.inferred).length, 0);
              summary.notlar += unit.outcomes.filter((outcome) => outcome.note).length;
              summary.codeGenerated += unit.outcomes.filter((outcome) => outcome.codeGenerated).length;
              summary.noOutcomeSections += unit.noOutcomeSection ? 1 : 0;
            } catch {
              missingThemes.push(theme.id);
              summary.eksikSayfalar.push(unitUrl);
            }
          }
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

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
