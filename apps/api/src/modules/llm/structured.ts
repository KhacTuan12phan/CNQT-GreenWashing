import { createHash } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';
import { computeCostUsd, type ModelPrice } from './pricing';

export const DEFAULT_MODEL = 'claude-opus-5-5';

/** Bản ghi một lệnh gọi LLM — ghi vào bảng llm_calls (không lưu prompt thô, chỉ hash). */
export interface LlmCallRecord {
  purpose: string;
  model: string;
  promptHash: Buffer;
  schemaName: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  costUsd: number | null;
  status: 'ok' | 'error' | 'refused' | 'invalid_output';
  /** Số lần gọi lại do output không hợp lệ (SDK tự retry lỗi mạng/429/5xx thêm theo ANTHROPIC_MAX_RETRIES). */
  retries: number;
  error: string | null;
  response: unknown;
}

/** Phần tối thiểu của client Anthropic cần dùng (để test thay bằng client giả). */
export interface MessagesClient {
  messages: {
    create(body: Anthropic.MessageCreateParamsNonStreaming): PromiseLike<Anthropic.Message>;
  };
}

export interface LlmSettings {
  model: string;
  effort: 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  priceOverride?: Partial<ModelPrice>;
}

export interface StructuredCall<T> {
  purpose: string;
  schemaName: string;
  /** JSON Schema gửi trong output_config.format (mọi object phải có additionalProperties: false). */
  jsonSchema: Record<string, unknown>;
  /** Zod schema kiểm tra lại output ở phía server. */
  validator: z.ZodType<T>;
  system: string;
  user: string;
  maxTokens?: number;
  /** Tổng số lần gọi tối đa khi output không hợp lệ (mặc định 2). */
  maxAttempts?: number;
}

export type StructuredResult<T> =
  | { ok: true; data: T; record: LlmCallRecord }
  | { ok: false; reason: LlmCallRecord['status']; record: LlmCallRecord };

export function createAnthropicClient(opts: { apiKey: string; timeoutMs: number; maxRetries: number }): MessagesClient {
  return new Anthropic({ apiKey: opts.apiKey, timeout: opts.timeoutMs, maxRetries: opts.maxRetries });
}

export function hashPrompt(parts: unknown): Buffer {
  return createHash('sha256').update(JSON.stringify(parts)).digest();
}

function describeError(err: unknown): string {
  if (err instanceof Anthropic.APIError) return `${err.status ?? 'network'} ${err.name}: ${err.message}`.slice(0, 500);
  if (err instanceof Error) return `${err.name}: ${err.message}`.slice(0, 500);
  return String(err).slice(0, 500);
}

/**
 * Gọi Messages API với structured output (output_config.format = json_schema), kiểm tra lại bằng zod,
 * gọi lại khi output không hợp lệ. Luôn trả về bản ghi để ghi log, kể cả khi lỗi.
 */
export async function callStructured<T>(
  client: MessagesClient,
  settings: LlmSettings,
  call: StructuredCall<T>,
): Promise<StructuredResult<T>> {
  const body: Anthropic.MessageCreateParamsNonStreaming = {
    model: settings.model,
    max_tokens: call.maxTokens ?? 16_000,
    system: call.system,
    messages: [{ role: 'user', content: call.user }],
    output_config: {
      format: { type: 'json_schema', schema: call.jsonSchema },
      ...(settings.effort === 'none' ? {} : { effort: settings.effort }),
    },
  };
  const promptHash = hashPrompt({ model: body.model, system: body.system, messages: body.messages, output_config: body.output_config });
  const maxAttempts = Math.max(1, call.maxAttempts ?? 2);

  let inputTokens = 0;
  let outputTokens = 0;
  let cacheCreation = 0;
  let cacheRead = 0;
  let sawUsage = false;
  let lastError: string | null = null;
  let lastStatus: LlmCallRecord['status'] = 'error';
  let lastResponse: unknown = null;
  const started = performance.now();

  const record = (status: LlmCallRecord['status'], attempts: number, response: unknown, error: string | null): LlmCallRecord => ({
    purpose: call.purpose,
    model: settings.model,
    promptHash,
    schemaName: call.schemaName,
    inputTokens: sawUsage ? inputTokens + cacheCreation + cacheRead : null,
    outputTokens: sawUsage ? outputTokens : null,
    latencyMs: Math.round(performance.now() - started),
    costUsd: sawUsage
      ? computeCostUsd(
          settings.model,
          { inputTokens, outputTokens, cacheCreationInputTokens: cacheCreation, cacheReadInputTokens: cacheRead },
          settings.priceOverride,
        )
      : null,
    status,
    retries: Math.max(0, attempts - 1),
    error,
    response,
  });

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let msg: Anthropic.Message;
    try {
      msg = await client.messages.create(body);
    } catch (err) {
      // Lỗi API/mạng: SDK đã tự retry; không gọi lại thêm ở tầng này.
      return { ok: false, reason: 'error', record: record('error', attempt, null, describeError(err)) };
    }
    sawUsage = true;
    inputTokens += msg.usage.input_tokens;
    outputTokens += msg.usage.output_tokens;
    cacheCreation += msg.usage.cache_creation_input_tokens ?? 0;
    cacheRead += msg.usage.cache_read_input_tokens ?? 0;

    if (msg.stop_reason === 'refusal') {
      const category = msg.stop_details?.category ?? null;
      return {
        ok: false,
        reason: 'refused',
        record: record('refused', attempt, { stop_reason: msg.stop_reason, category }, `refusal${category ? `: ${category}` : ''}`),
      };
    }

    const text = msg.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');

    if (msg.stop_reason === 'max_tokens') {
      lastStatus = 'invalid_output';
      lastError = 'max_tokens: output bị cắt';
      lastResponse = { stop_reason: msg.stop_reason };
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      lastStatus = 'invalid_output';
      lastError = 'output không phải JSON hợp lệ';
      lastResponse = { stop_reason: msg.stop_reason, text: text.slice(0, 2000) };
      continue;
    }
    const v = call.validator.safeParse(parsed);
    if (!v.success) {
      lastStatus = 'invalid_output';
      lastError = `output sai schema: ${v.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`.slice(0, 500);
      lastResponse = parsed;
      continue;
    }
    return { ok: true, data: v.data, record: record('ok', attempt, parsed, null) };
  }
  return { ok: false, reason: lastStatus, record: record(lastStatus, maxAttempts, lastResponse, lastError) };
}
