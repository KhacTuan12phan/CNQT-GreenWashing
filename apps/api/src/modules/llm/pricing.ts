/**
 * Bảng giá Anthropic API (USD / 1 triệu token, giá first-party, cập nhật 2026-11).
 * Dùng để ghi cost_usd cho từng lệnh gọi trong llm_calls. Model không có trong bảng → dùng
 * LLM_PRICE_INPUT_PER_MTOK / LLM_PRICE_OUTPUT_PER_MTOK, nếu không có thì cost_usd = null (không đoán).
 */
export interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
  /** Giá đọc cache riêng của model (nếu khác mặc định 0.1× giá input). */
  cacheReadPerMTok?: number;
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  'claude-fable-5-2': { inputPerMTok: 8, outputPerMTok: 40, cacheReadPerMTok: 0.2 },
  'claude-fable-5-1': { inputPerMTok: 10, outputPerMTok: 50 },
  'claude-fable-5': { inputPerMTok: 10, outputPerMTok: 50 },
  'claude-opus-5-5': { inputPerMTok: 4, outputPerMTok: 20, cacheReadPerMTok: 0.2 },
  'claude-opus-5': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-opus-4-8': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-opus-4-7': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-opus-4-6': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-sonnet-5-5': { inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.1 },
  'claude-sonnet-5': { inputPerMTok: 2, outputPerMTok: 10 },
  'claude-sonnet-4-6': { inputPerMTok: 3, outputPerMTok: 15 },
  'claude-haiku-5-5': { inputPerMTok: 0.1, outputPerMTok: 0.5 },
  'claude-haiku-4-5': { inputPerMTok: 1, outputPerMTok: 5 },
};

/** Hệ số giá so với input thường: ghi cache (TTL 5 phút) 1.25×, đọc cache mặc định 0.1× (một số model có giá riêng). */
const CACHE_WRITE_MULT = 1.25;
const CACHE_READ_MULT = 0.1;

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens?: number | null;
  cacheReadInputTokens?: number | null;
}

export function priceFor(model: string, override?: Partial<ModelPrice>): ModelPrice | null {
  if (override?.inputPerMTok !== undefined && override.outputPerMTok !== undefined) {
    return { inputPerMTok: override.inputPerMTok, outputPerMTok: override.outputPerMTok };
  }
  return MODEL_PRICES[model] ?? null;
}

/** Chi phí USD của một lệnh gọi; null nếu không biết giá model. Làm tròn 6 chữ số (numeric(12,6)). */
export function computeCostUsd(model: string, u: TokenUsage, override?: Partial<ModelPrice>): number | null {
  const p = priceFor(model, override);
  if (!p) return null;
  const inPerTok = p.inputPerMTok / 1_000_000;
  const outPerTok = p.outputPerMTok / 1_000_000;
  const cost =
    u.inputTokens * inPerTok +
    (u.cacheCreationInputTokens ?? 0) * inPerTok * CACHE_WRITE_MULT +
    (u.cacheReadInputTokens ?? 0) * (p.cacheReadPerMTok !== undefined ? p.cacheReadPerMTok / 1_000_000 : inPerTok * CACHE_READ_MULT) +
    u.outputTokens * outPerTok;
  return Math.round(cost * 1e6) / 1e6;
}
