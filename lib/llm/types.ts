import type { ZodType } from "zod";

export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };
export type LlmTransportInput = { model: string; messages: LlmMessage[]; temperature?: number; timeoutMs: number };
export type LlmTransportOutput = {
  content: string;
  promptTokens: number;
  completionTokens: number;
  raw?: unknown;
};
export type LlmTransport = (input: LlmTransportInput) => Promise<LlmTransportOutput>;

export type LlmCallOptions = {
  userId?: string | null;
  profileId?: string | null;
  verify?: boolean;
  model?: string;
  temperature?: number;
};

export type LlmGenerateResult<T> = { data: T; model: string; skill: string; skillVersion: number; inputTokens: number; outputTokens: number; cost: number };

export type LlmSkill = { key: string; version: number; system: string; userTemplate: string; outputSchema: string; active: boolean };

export type LlmSchema = ZodType<unknown>;
