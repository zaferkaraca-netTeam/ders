import { prisma } from "@/lib/db";
import type { LlmCallOptions, LlmGenerateResult, LlmMessage, LlmTransport, LlmTransportInput } from "./types";
import type { ZodType } from "zod";

const DEFAULT_TIMEOUT = 60_000;
const DEFAULT_INPUT_PRICE = 0.15;
const DEFAULT_OUTPUT_PRICE = 0.60;
const DEFAULT_DAILY_BUDGET = 5;

let transportOverride: LlmTransport | null = null;
export function setLlmTransportForTests(transport: LlmTransport | null) {
  transportOverride = transport;
}

function modelFor(options: LlmCallOptions): string {
  return options.model || (options.verify ? process.env.LLM_VERIFY_MODEL : "") || process.env.LLM_MODEL || "gpt-4o-mini";
}

async function settingNumber(key: string, fallback: number): Promise<number> {
  const row = await prisma.appSetting.findUnique({ where: { key } }).catch(() => null);
  const value = row?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

async function dailyCost(): Promise<number> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const row = await prisma.usageLog.aggregate({ where: { createdAt: { gte: start }, success: true }, _sum: { cost: true } });
  return Number(row._sum.cost || 0);
}

function defaultTransport(input: LlmTransportInput): Promise<{ content: string; promptTokens: number; completionTokens: number; raw?: unknown }> {
  const apiKey = process.env.LLM_API_KEY;
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  if (!apiKey) throw new Error("LLM_NOT_CONFIGURED");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);
  return fetch(`${base}/chat/completions`, {
    method: "POST",
    signal: controller.signal,
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: input.model,
      messages: input.messages,
      temperature: input.temperature ?? 0.2,
      response_format: { type: "json_object" },
    }),
  }).then(async (response) => {
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const error = new Error(`LLM_HTTP_${response.status}${text ? `: ${text.slice(0, 200)}` : ""}`);
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }
    const data = await response.json() as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      model?: string;
    };
    return {
      content: data.choices?.[0]?.message?.content || "",
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      raw: data,
    };
  }).finally(() => clearTimeout(timer));
}

async function callWithRetry(input: LlmTransportInput): Promise<{ content: string; promptTokens: number; completionTokens: number; raw?: unknown }> {
  const transport = transportOverride || defaultTransport;
  let last: unknown;
  for (let attempt = 0; attempt <= 2; attempt += 1) {
    try {
      return await transport(input);
    } catch (error) {
      last = error;
      const status = (error as { status?: number }).status;
      const transient = !status || status === 408 || status === 429 || status >= 500;
      if (!transient || attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** attempt));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

function render(template: string, input: unknown): string {
  return template.replaceAll("{{input}}", JSON.stringify(input, null, 2));
}

export async function generateJson<T>(
  skill: string,
  input: unknown,
  schema: ZodType<T>,
  options: LlmCallOptions = {},
): Promise<LlmGenerateResult<T>> {
  const prompt = await prisma.skillPrompt.findFirst({ where: { key: skill, active: true }, orderBy: { version: "desc" } });
  if (!prompt) throw new Error(`SKILL_NOT_FOUND:${skill}`);
  const model = modelFor(options);
  const budget = await settingNumber("LLM_DAILY_BUDGET_USD", DEFAULT_DAILY_BUDGET);
  if ((await dailyCost()) >= budget) throw new Error("LLM_BUDGET_EXCEEDED");
  const messages: LlmMessage[] = [
    { role: "system", content: prompt.system },
    { role: "user", content: render(prompt.userTemplate, input) },
  ];
  const started = Date.now();
  let promptTokens = 0;
  let outputTokens = 0;
  let success = false;
  try {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await callWithRetry({ model, messages: attempt === 0 ? messages : [...messages, { role: "user", content: `Önceki çıktı şema doğrulamasından geçmedi: ${String(lastError).slice(0, 300)}. Yalnızca geçerli JSON döndür.` }], temperature: options.temperature, timeoutMs: DEFAULT_TIMEOUT });
      promptTokens += response.promptTokens;
      outputTokens += response.completionTokens;
      try {
        const parsed = JSON.parse(response.content) as unknown;
        const data = schema.parse(parsed);
        success = true;
        return { data, model, skill, skillVersion: prompt.version, inputTokens: promptTokens, outputTokens, cost: await logUsage({ userId: options.userId, profileId: options.profileId, skill, version: prompt.version, model, promptTokens, outputTokens, durationMs: Date.now() - started, success: true }) };
      } catch (error) {
        lastError = error;
        if (attempt === 1) throw error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("LLM_SCHEMA_ERROR");
  } catch (error) {
    await logUsage({ userId: options.userId, profileId: options.profileId, skill, version: prompt.version, model, promptTokens, outputTokens, durationMs: Date.now() - started, success: false });
    throw error;
  }
}

async function logUsage(input: { userId?: string | null; profileId?: string | null; skill: string; version: number; model: string; promptTokens: number; outputTokens: number; durationMs: number; success: boolean }): Promise<number> {
  const inputPrice = await settingNumber("LLM_INPUT_PRICE_PER_MTOK", DEFAULT_INPUT_PRICE);
  const outputPrice = await settingNumber("LLM_OUTPUT_PRICE_PER_MTOK", DEFAULT_OUTPUT_PRICE);
  const cost = (input.promptTokens / 1_000_000) * inputPrice + (input.outputTokens / 1_000_000) * outputPrice;
  await prisma.usageLog.create({ data: { userId: input.userId || null, profileId: input.profileId || null, kind: "LLM", skill: input.skill, skillVersion: input.version, model: input.model, promptTokens: input.promptTokens, completionTokens: input.outputTokens, cost, durationMs: input.durationMs, success: input.success } }).catch(() => undefined);
  return cost;
}
