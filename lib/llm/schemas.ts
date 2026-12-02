import { z } from "zod";

const generatedQuestionBase = z.object({
  stem: z.string().min(10).max(1000),
  options: z.array(z.object({ label: z.string(), text: z.string().min(1).max(300), rationale: z.string().max(500) })).min(3).max(4),
  correctAnswer: z.string(),
  solution: z.array(z.string().min(1)).min(1),
  hint: z.string().min(1).max(500),
  difficulty: z.number().int().min(1).max(5),
  bloom: z.enum(["REMEMBER", "UNDERSTAND", "APPLY", "ANALYZE", "EVALUATE", "CREATE"]),
  outcomeCode: z.string(),
  componentLetter: z.string().optional().nullable(),
});

export const generatedQuestionSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value;
  const input = value as Record<string, unknown>;
  const next = { ...input };
  if (!next.stem && typeof next.question === "string") next.stem = next.question;
  const rationales = (next.distractorRationales && typeof next.distractorRationales === "object") ? next.distractorRationales as Record<string, unknown> : {};
  if (Array.isArray(next.options)) {
    next.options = next.options.map((option) => {
      if (!option || typeof option !== "object") return option;
      const item = option as Record<string, unknown>;
      return { ...item, rationale: item.rationale || rationales[String(item.label)] || "" };
    });
  }
  if (typeof next.bloom === "string") next.bloom = next.bloom.toUpperCase();
  if (!next.bloom) next.bloom = "UNDERSTAND";
  return next;
}, generatedQuestionBase);
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export const blindSolveSchema = z.object({ answer: z.string(), confidence: z.number().min(0).max(1).optional() });
export const rubricSchema = z.object({
  outcomeFit: z.number().int().min(1).max(5),
  languageFit: z.number().int().min(1).max(5),
  singleCorrect: z.number().int().min(1).max(5),
  distractorQuality: z.number().int().min(1).max(5),
  difficultyFit: z.number().int().min(1).max(5),
  reason: z.string().max(500),
});
export const openScoreSchema = z.object({ score: z.number().min(0).max(100), feedback: z.string().max(1000), missingStep: z.string().max(500).optional().nullable() });
export const outcomeTopicSchema = z.object({ matches: z.array(z.object({ outcomeCode: z.string(), topicTitle: z.string(), confidence: z.number().min(0).max(1) })) });
