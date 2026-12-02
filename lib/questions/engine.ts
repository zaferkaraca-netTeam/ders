import { prisma } from "@/lib/db";
import { generateJson } from "@/lib/llm";
import { getTopicContext } from "@/lib/llm/context";
import { generatedQuestionSchema, type GeneratedQuestion } from "@/lib/llm/schemas";
import { z } from "zod";

const verifyResultSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value;
  const raw = value as Record<string, unknown>;
  const wrapped = (raw.VerifyResult || raw.rubric || raw) as Record<string, unknown>;
  return {
    blindAnswer: wrapped.blindAnswer ?? wrapped.answer ?? null,
    outcomeFit: wrapped.outcomeFit ?? wrapped.suitabilityToOutcome,
    languageFit: wrapped.languageFit ?? wrapped.languageLevelSuitability,
    singleCorrect: wrapped.singleCorrect ?? wrapped.singleCorrectAnswer,
    distractorQuality: wrapped.distractorQuality ?? wrapped.misdirectionQuality,
    difficultyFit: wrapped.difficultyFit ?? wrapped.difficultyConsistency,
    reason: wrapped.reason ?? wrapped.note ?? "rubrik",
  };
}, z.object({
  blindAnswer: z.string().optional().nullable(),
  outcomeFit: z.number().int().min(1).max(5),
  languageFit: z.number().int().min(1).max(5),
  singleCorrect: z.number().int().min(1).max(5),
  distractorQuality: z.number().int().min(1).max(5),
  difficultyFit: z.number().int().min(1).max(5),
  reason: z.string().max(1000),
}));

function normalize(value: string): string {
  return value.toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

export function optionCountFromLevel(level: string): number {
  const match = level.match(/(\d+)\.\s*S[ıi]n[ıi]f/i);
  if (match) return Number(match[1]) <= 3 ? 3 : 4;
  return 4;
}

export function forbidden(value: string): boolean {
  return /hepsi|hiçbiri|tümü|none of|all of/i.test(value);
}

export function normalizeNumericAnswer(value: string): number | null {
  const cleaned = value.replace(/,/g, ".").replace(/[^\d./-]/g, "").trim();
  if (!cleaned) return null;
  if (cleaned.includes("/")) {
    const [a, b] = cleaned.split("/").map(Number);
    return Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : null;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeOptions(question: GeneratedQuestion, expected: number): GeneratedQuestion {
  if (expected !== 3 || question.options.length !== 4) return question;
  const correctLabel = question.correctAnswer.trim().toUpperCase();
  const candidates = question.options.filter((option) => option.label.trim().toUpperCase() !== correctLabel);
  const removeLabel = candidates[candidates.length - 1]?.label;
  const kept = question.options.filter((option) => option.label !== removeLabel).map((option, index) => ({ ...option, label: String.fromCharCode(65 + index) }));
  const newCorrect = kept.find((option) => option.text === question.options.find((item) => item.label === question.correctAnswer)?.text)?.label || question.correctAnswer;
  return { ...question, options: kept, correctAnswer: newCorrect };
}

function validateCode(question: GeneratedQuestion, context: Awaited<ReturnType<typeof getTopicContext>>): string[] {
  const errors: string[] = [];
  const expected = optionCountFromLevel(context.level);
  if (question.options.length !== expected && !(expected === 4 && question.options.length === 3)) errors.push(`seçenek sayısı ${question.options.length}; beklenen ${expected}`);
  const labels = question.options.map((option) => option.label.trim().toUpperCase());
  if (new Set(labels).size !== labels.length) errors.push("yinelenen seçenek etiketi");
  if (!labels.includes(question.correctAnswer.trim().toUpperCase())) errors.push("doğru cevap seçeneklerde yok");
  if (question.options.some((option) => forbidden(option.text)) || forbidden(question.stem)) errors.push("yasaklı kalıp (hepsi/hiçbiri)");
  if (question.stem.length < 10 || question.stem.length > 1000) errors.push("kök uzunluğu sınır dışı");
  if (question.options.some((option) => !option.rationale?.trim())) errors.push("çeldirici gerekçesi eksik");
  if (question.solution.length === 0) errors.push("çözüm adımı yok");
  return errors;
}

async function similarStemExists(outcomeId: string, stem: string): Promise<boolean> {
  const rows = await prisma.question.findMany({ where: { outcomeId }, select: { stem: true } });
  const normalized = normalize(stem);
  return rows.some((row) => {
    const other = normalize(row.stem);
    if (other === normalized) return true;
    const a = new Set(normalized.split(" "));
    const b = new Set(other.split(" "));
    const intersection = [...a].filter((token) => b.has(token)).length;
    return intersection / Math.max(1, new Set([...a, ...b]).size) > 0.8;
  });
}

export async function getTopicContextByOutcome(outcomeId: string) {
  const outcome = await prisma.outcome.findUnique({
    where: { id: outcomeId },
    include: {
      components: { orderBy: { order: "asc" } },
      unit: {
        include: {
          outcomes: { include: { components: { orderBy: { order: "asc" } } } },
          subject: { include: { level: { include: { educationSystem: true } } } },
          topics: true,
        },
      },
    },
  });
  if (!outcome?.unit) throw new Error("OUTCOME_NOT_FOUND");
  const unit = outcome.unit;
  const subject = unit.subject;
  return {
    educationSystem: subject.level.educationSystem.name,
    level: subject.level.name,
    subject: subject.name,
    subjectSlug: subject.slug,
    unit: unit.title,
    lessonHours: unit.lessonHours,
    topic: unit.topics[0]?.title || unit.title,
    language: /ingilizce|english/i.test(subject.name) ? "en" : /almanca|deutsch/i.test(subject.name) ? "de" : "tr",
    keyConcepts: unit.keyConcepts,
    generalizations: unit.generalizations,
    outcomes: unit.outcomes.map((item) => ({
      id: item.id,
      code: item.code,
      description: item.description,
      note: item.note,
      components: item.components.map((component) => ({ id: component.id, letter: component.letter, description: component.description })),
    })),
  };
}

export async function generateQuestionsForOutcome(outcomeId: string, count: number, userId?: string) {
  const context = await getTopicContextByOutcome(outcomeId);
  const outcome = context.outcomes.find((item) => item.id === outcomeId);
  if (!outcome) throw new Error("OUTCOME_NOT_FOUND");
  const componentMap = new Map(outcome.components.map((component) => [component.letter, component.id]));
  const saved: { status: string; reason?: string }[] = [];
  for (let index = 0; index < count; index += 1) {
    let accepted = false;
    for (let attempt = 0; attempt < 2 && !accepted; attempt += 1) {
      try {
        const generated = await generateJson("soru-uret", {
          context,
          outcome,
          instance: index + 1,
          attempt: attempt + 1,
          rules: "Tek kazanım; görsel yok; seçenek sayısı sınıf düzeyine uygun; her çeldirici tipik hata.",
        }, generatedQuestionSchema, { userId });
        generated.data = normalizeOptions(generated.data, optionCountFromLevel(context.level));
        const errors = validateCode(generated.data, context);
        if (errors.length > 0) throw new Error(errors.join("; "));
        if (await similarStemExists(outcomeId, generated.data.stem)) throw new Error("BENZER_SORU");
        const correctText = generated.data.options.find((option) => option.label === generated.data.correctAnswer)?.text || "";
        const verify = await generateJson("soru-dogrula", {
          context,
          outcome,
          question: { stem: generated.data.stem, options: generated.data.options.map((option) => ({ label: option.label, text: option.text })), difficulty: generated.data.difficulty, bloom: generated.data.bloom },
        }, verifyResultSchema, { userId });
        if (verify.data.blindAnswer) {
          const blind = normalizeNumericAnswer(verify.data.blindAnswer);
          const expected = normalizeNumericAnswer(correctText);
          const matches = blind !== null && expected !== null ? blind === expected : normalize(verify.data.blindAnswer) === normalize(correctText) || normalize(verify.data.blindAnswer) === normalize(generated.data.correctAnswer);
          if (!matches) throw new Error("KÖR ÇÖZÜM UYUŞMAZLIĞI");
        }
        const scores = [verify.data.outcomeFit, verify.data.languageFit, verify.data.singleCorrect, verify.data.distractorQuality, verify.data.difficultyFit];
        if (scores.some((score) => score < 3)) throw new Error(`RUBRİK: ${verify.data.reason}`);
        const component = generated.data.componentLetter ? componentMap.get(generated.data.componentLetter) : undefined;
        const question = await prisma.question.create({
          data: {
            outcomeId,
            outcomeComponentId: component || null,
            type: "MULTIPLE_CHOICE",
            stem: generated.data.stem,
            options: generated.data.options,
            correctAnswer: { label: generated.data.correctAnswer },
            solution: generated.data.solution,
            hint: generated.data.hint,
            difficulty: generated.data.difficulty,
            bloom: generated.data.bloom,
            status: "VERIFIED",
            source: "GENERATED",
            validationNotes: `Kör cevap: ${verify.data.blindAnswer || "yok"}; rubrik: ${scores.join("/")}`,
            validatedAt: new Date(),
          },
        });
        await prisma.auditLog.create({ data: { actorId: userId || null, action: "question.generated", entityType: "Question", entityId: question.id, after: { outcomeCode: outcome.code, model: generated.model, skillVersion: generated.skillVersion } } });
        saved.push({ status: "VERIFIED" });
        accepted = true;
      } catch (error) {
        if (attempt === 1) saved.push({ status: "REJECTED", reason: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  return saved;
}
