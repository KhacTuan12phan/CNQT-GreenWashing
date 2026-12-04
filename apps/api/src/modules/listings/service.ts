import { createHash } from 'node:crypto';
import { parseFiberComposition, type ListingDetail, type ListingInput } from '@cnqt/shared';
import type { TenantContext } from '../../db/tx';
import type { AuditActor } from '../../lib/audit';
import type { ClaimDetector } from '../claims/detector';
import type { ListingStore } from './store';

/** JSON với khoá sắp xếp ổn định — để băm đầu vào (phát hiện trùng lặp, tái lập). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

export function inputHash(input: ListingInput): Buffer {
  return createHash('sha256').update(stableStringify(input)).digest();
}

export interface AnalyzeDeps {
  store: ListingStore;
  detector: ClaimDetector;
}

/**
 * Luồng G2: phân tích thành phần sợi → phát hiện/phân loại claim (LLM hoặc heuristic) → ghi log LLM →
 * lưu kết quả + audit. Không tự kết luận vi phạm; thẩm định 3 nhánh làm ở G3.
 */
export async function analyzeListing(
  deps: AnalyzeDeps,
  ctx: TenantContext,
  actor: AuditActor,
  input: ListingInput,
  opts: { listingId?: string } = {},
): Promise<{ detail: ListingDetail; created: boolean }> {
  const fibers = parseFiberComposition(input.composition);
  const detection = await deps.detector.detect({
    title: input.title,
    description: input.description,
    bullets: input.bullets,
    badges: input.badges,
    composition: input.composition,
  });

  // Mọi lệnh gọi LLM đều được ghi, kể cả khi lỗi và đã fallback sang heuristic
  const llmCallId = detection.llmCall ? await deps.store.logLlmCall(ctx, detection.llmCall) : null;
  const meta = { ...detection.meta, llmCallId };

  const { id, created } = await deps.store.saveAnalysis(ctx, actor, {
    input,
    inputHash: inputHash(input),
    fibers,
    claims: detection.claims,
    meta,
    llmCallId,
    listingId: opts.listingId,
  });
  const detail = await deps.store.getDetail(ctx, id);
  if (!detail) throw new Error('không đọc lại được listing vừa lưu');
  return { detail, created };
}
