export type ImportOutcome = { code: string; description: string };
export type ImportTopic = {
  order: number;
  title: string;
  outcomes: ImportOutcome[];
};
export type ImportUnit = { order: number; title: string; topics: ImportTopic[] };
export type ImportSubject = {
  level: string;
  slug: string;
  name: string;
  description?: string;
  units: ImportUnit[];
};
export type ImportBundle = { subjects: ImportSubject[] };

export type ImportSummary = {
  subjects: number;
  units: number;
  topics: number;
  outcomes: number;
};

const JSON_KEYS = ["level", "slug", "name", "units"] as const;

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asOrder(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function parseJsonCurriculum(raw: string): ImportBundle {
  const parsed: unknown = JSON.parse(raw);
  const root = Array.isArray(parsed)
    ? { subjects: parsed }
    : (parsed as Record<string, unknown> | null);
  if (!root || typeof root !== "object") throw new Error("JSON kökü nesne olmalı.");

  const subjectList = Array.isArray(root)
    ? root
    : Array.isArray((root as Record<string, unknown>).subjects)
      ? ((root as Record<string, unknown>).subjects as unknown[])
      : JSON_KEYS.every((key) => key in (root as Record<string, unknown>))
        ? [root]
        : [];

  if (subjectList.length === 0) throw new Error("JSON içinde ders bulunamadı.");

  const subjects = subjectList.map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`${index + 1}. ders geçersiz.`);
    const s = item as Record<string, unknown>;
    const level = asText(s.level);
    const name = asText(s.name);
    const slug = asText(s.slug);
    const unitsRaw = Array.isArray(s.units) ? s.units : [];
    if (!level || !name || !slug) throw new Error(`${index + 1}. ders için level, name ve slug zorunlu.`);

    const units = unitsRaw.map((unitItem, unitIndex) => {
      if (!unitItem || typeof unitItem !== "object") throw new Error(`${name}: ${unitIndex + 1}. ünite geçersiz.`);
      const u = unitItem as Record<string, unknown>;
      const title = asText(u.title);
      if (!title) throw new Error(`${name}: ${unitIndex + 1}. ünite adı zorunlu.`);
      const topicsRaw = Array.isArray(u.topics) ? u.topics : [];
      const topics = topicsRaw.map((topicItem, topicIndex) => {
        if (!topicItem || typeof topicItem !== "object") throw new Error(`${name}: ${title} konusu geçersiz.`);
        const t = topicItem as Record<string, unknown>;
        const topicTitle = asText(t.title);
        if (!topicTitle) throw new Error(`${name}: ${title} / ${topicIndex + 1}. konu adı zorunlu.`);
        const outcomesRaw = Array.isArray(t.outcomes) ? t.outcomes : [];
        const outcomes = outcomesRaw.map((outcomeItem, outcomeIndex) => {
          if (!outcomeItem || typeof outcomeItem !== "object") throw new Error(`${name}: ${topicTitle} kazanımı geçersiz.`);
          const o = outcomeItem as Record<string, unknown>;
          const code = asText(o.code);
          const description = asText(o.description);
          if (!code || !description) throw new Error(`${name}: ${topicTitle} / ${outcomeIndex + 1}. kazanım kodu ve açıklaması zorunlu.`);
          return { code, description };
        });
        return { order: asOrder(t.order, topicIndex + 1), title: topicTitle, outcomes };
      });
      return { order: asOrder(u.order, unitIndex + 1), title, topics };
    });

    return {
      level,
      slug,
      name,
      description: asText(s.description),
      units,
    };
  });

  return { subjects };
}

export function parseCsvCurriculum(raw: string): ImportBundle {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) throw new Error("CSV en az başlık ve bir satır içermeli.");
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const required = ["level", "subjectslug", "subjectname", "unitorder", "unittitle", "topicorder", "topictitle", "outcomecode", "outcomedescription"];
  for (const key of required) {
    if (!header.includes(key)) throw new Error(`CSV başlığında ${key} yok.`);
  }
  const get = (row: string[], key: string) => row[header.indexOf(key)]?.trim() || "";

  const subjects = new Map<string, ImportSubject>();
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.every((cell) => !cell.trim())) continue;
    const level = get(row, "level");
    const slug = get(row, "subjectslug");
    const name = get(row, "subjectname");
    const unitTitle = get(row, "unittitle");
    const topicTitle = get(row, "topictitle");
    const code = get(row, "outcomecode");
    const description = get(row, "outcomedescription");
    if (!level || !slug || !name || !unitTitle || !topicTitle || !code || !description) {
      throw new Error(`CSV ${i + 1}. satırda zorunlu alan eksik.`);
    }
    const subjectKey = `${level}::${slug}`;
    const subject = subjects.get(subjectKey) ?? { level, slug, name, description: "", units: [] };
    const unitOrder = asOrder(get(row, "unitorder"), subject.units.length + 1);
    let unit = subject.units.find((item) => item.order === unitOrder);
    if (!unit) {
      unit = { order: unitOrder, title: unitTitle, topics: [] };
      subject.units.push(unit);
    }
    const topicOrder = asOrder(get(row, "topicorder"), unit.topics.length + 1);
    let topic = unit.topics.find((item) => item.order === topicOrder);
    if (!topic) {
      topic = { order: topicOrder, title: topicTitle, outcomes: [] };
      unit.topics.push(topic);
    }
    if (!topic.outcomes.some((outcome) => outcome.code === code)) {
      topic.outcomes.push({ code, description });
    }
    subjects.set(subjectKey, subject);
  }

  return { subjects: [...subjects.values()] };
}

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quoted) {
      if (ch === '"' && raw[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseCurriculumInput(format: "json" | "csv", raw: string): ImportBundle {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("İçe aktarılacak içerik boş.");
  return format === "csv" ? parseCsvCurriculum(trimmed) : parseJsonCurriculum(trimmed);
}

export function summarizeBundle(bundle: ImportBundle): ImportSummary {
  const units = bundle.subjects.reduce((sum, subject) => sum + subject.units.length, 0);
  const topics = bundle.subjects.reduce(
    (sum, subject) => sum + subject.units.reduce((uSum, unit) => uSum + unit.topics.length, 0), 0);
  const outcomes = bundle.subjects.reduce(
    (sum, subject) => sum + subject.units.reduce(
      (uSum, unit) => uSum + unit.topics.reduce((tSum, topic) => tSum + topic.outcomes.length, 0), 0), 0);
  return { subjects: bundle.subjects.length, units, topics, outcomes };
}

export const CSV_TEMPLATE = [
  "level,subjectSlug,subjectName,unitOrder,unitTitle,topicOrder,topicTitle,outcomeCode,outcomeDescription",
  "5. sınıf,matematik,Matematik,1,Doğal Sayılar,1,Doğal Sayılar,M.5.1.1.1,Milyonlar basamağına kadar sayıları okur ve yazar.",
].join("\n");
