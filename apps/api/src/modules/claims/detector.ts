import {
  detectClaimsHeuristic,
  HEURISTIC_DETECTOR_VERSION,
  type AnalysisMeta,
  type ClaimDetectionInput,
  type ClaimDetectorMode,
  type DetectedClaim,
} from '@cnqt/shared';
import type { Env } from '../../config/env';
import { createAnthropicClient, DEFAULT_MODEL, type LlmCallRecord, type LlmSettings, type MessagesClient } from '../llm/structured';
import { detectClaimsWithLlm } from './llm-detector';

export interface DetectionOutcome {
  claims: DetectedClaim[];
  meta: AnalysisMeta;
  /** Bản ghi lệnh gọi LLM (cả khi lỗi) - cần ghi vào llm_calls. */
  llmCall: LlmCallRecord | null;
}

export interface ClaimDetector {
  readonly mode: ClaimDetectorMode;
  detect(input: ClaimDetectionInput & { composition?: string }): Promise<DetectionOutcome>;
}

const FALLBACK_REASON: Record<LlmCallRecord['status'], string> = {
  ok: 'ok',
  error: 'llm_error',
  refused: 'llm_refused',
  invalid_output: 'llm_invalid_output',
};

export function llmSettingsFromEnv(env: Env): LlmSettings {
  return {
    model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL,
    effort: env.ANTHROPIC_EFFORT,
    priceOverride: {
      inputPerMTok: env.LLM_PRICE_INPUT_PER_MTOK,
      outputPerMTok: env.LLM_PRICE_OUTPUT_PER_MTOK,
    },
  };
}

/**
 * Chọn bộ phát hiện:
 *  - heuristic: luôn dùng luật.
 *  - llm: dùng Claude; thiếu API key hoặc lỗi → fallback heuristic (ghi lý do vào analysis_meta).
 *  - auto: llm nếu có ANTHROPIC_API_KEY, ngược lại heuristic.
 */
export function createClaimDetector(env: Env, client?: MessagesClient | null): ClaimDetector {
  const mode = env.CLAIM_DETECTOR;
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  const llmClient =
    client ??
    (apiKey && mode !== 'heuristic'
      ? createAnthropicClient({ apiKey, timeoutMs: env.ANTHROPIC_TIMEOUT_MS, maxRetries: env.ANTHROPIC_MAX_RETRIES })
      : null);
  const settings = llmSettingsFromEnv(env);

  const heuristic = (
    input: ClaimDetectionInput,
    fallbackReason: string | null,
    llmCall: LlmCallRecord | null,
    started: number,
  ): DetectionOutcome => ({
    claims: detectClaimsHeuristic(input),
    meta: {
      mode,
      detector: 'heuristic',
      model: llmCall?.model ?? null,
      fallbackReason,
      parserVersion: HEURISTIC_DETECTOR_VERSION,
      durationMs: Math.round(performance.now() - started),
    },
    llmCall,
  });

  return {
    mode,
    async detect(input) {
      const started = performance.now();
      const useLlm = mode !== 'heuristic' && llmClient !== null;
      if (!useLlm) return heuristic(input, mode === 'heuristic' ? null : 'no_api_key', null, started);
      const res = await detectClaimsWithLlm(llmClient, settings, input);
      if (!res.ok) return heuristic(input, FALLBACK_REASON[res.reason], res.record, started);
      return {
        claims: res.claims,
        meta: {
          mode,
          detector: 'llm',
          model: settings.model,
          fallbackReason: null,
          droppedClaims: res.dropped,
          parserVersion: 'claim_extraction_v1',
          durationMs: Math.round(performance.now() - started),
        },
        llmCall: res.record,
      };
    },
  };
}
