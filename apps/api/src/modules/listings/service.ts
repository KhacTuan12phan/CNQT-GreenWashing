import { createHash } from 'node:crypto';
import {
  CONTENT_LANGUAGES,
  detectContentLanguage,
  parseFiberComposition,
  type ContentLanguage,
  type ListingDetail,
  type ListingInput,
  type ListingText,
} from '@cnqt/shared';
import type { TenantContext } from '../../db/tx';
import type { AuditActor } from '../../lib/audit';
import type { ClaimDetector } from '../claims/detector';
import type { ListingVerifier } from '../verification/service';
import type { ListingStore, SaveAnalysisArgs } from './store';

/** JSON với khoá sắp xếp ổn định - để băm đầu vào (phát hiện trùng lặp, tái lập). */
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

/** Đầu vào đã chuẩn hoá ngôn ngữ: `language` luôn có, `translations` chỉ chứa ngôn ngữ khác ngôn ngữ gốc. */
export type NormalizedListingInput = ListingInput & { language: ContentLanguage };

/** Đầu vào cho phép bỏ `translations` (mã cũ, test). */
export type ListingInputLike = Omit<ListingInput, 'translations'> & Partial<Pick<ListingInput, 'translations'>>;

export function normalizeListingInput(input: ListingInputLike): NormalizedListingInput {
  const language = input.language ?? detectContentLanguage(input.title, input.description, ...input.bullets);
  const translations: ListingInput['translations'] = {};
  for (const lang of CONTENT_LANGUAGES) {
    const t = input.translations?.[lang];
    if (lang !== language && t && t.title.trim() !== '') translations[lang] = t;
  }
  return { ...input, language, translations };
}

/** Các bản văn bản cần phát hiện claim: bản gốc trước, sau đó từng bản dịch. */
export function textVersions(input: NormalizedListingInput): { language: ContentLanguage; text: ListingText }[] {
  const out: { language: ContentLanguage; text: ListingText }[] = [
    { language: input.language, text: { title: input.title, description: input.description, bullets: input.bullets, badges: input.badges } },
  ];
  for (const lang of CONTENT_LANGUAGES) {
    const t = input.translations[lang];
    if (lang !== input.language && t) out.push({ language: lang, text: t });
  }
  return out;
}

export interface AnalyzeDeps {
  store: ListingStore;
  detector: ClaimDetector;
  /** G3: thẩm định ba nhánh ngay sau khi phát hiện claim. null/undefined = chỉ phân tích (G2). */
  verifier?: ListingVerifier | null;
}

/**
 * Luồng phân tích: thành phần sợi → phát hiện/phân loại claim (LLM hoặc heuristic) → ghi log LLM →
 * lưu kết quả + audit → (G3) thẩm định ba nhánh nếu có verifier. Kết quả là gợi ý cho người rà soát.
 */
export async function analyzeListing(
  deps: AnalyzeDeps,
  ctx: TenantContext,
  actor: AuditActor,
  rawInput: ListingInputLike,
  opts: { listingId?: string } = {},
): Promise<{ detail: ListingDetail; created: boolean }> {
  const input = normalizeListingInput(rawInput);
  const fibers = parseFiberComposition(input.composition);

  // Mỗi bản ngôn ngữ được phát hiện claim riêng, để span và trích dẫn khớp nguyên văn bản đó
  const claims: SaveAnalysisArgs['claims'] = [];
  let meta: SaveAnalysisArgs['meta'] | null = null;
  let primaryLlmCallId: string | null = null;
  for (const version of textVersions(input)) {
    const detection = await deps.detector.detect({ ...version.text, composition: input.composition });
    // Mọi lệnh gọi LLM đều được ghi, kể cả khi lỗi và đã fallback sang heuristic
    const llmCallId = detection.llmCall ? await deps.store.logLlmCall(ctx, detection.llmCall) : null;
    claims.push(...detection.claims.map((c) => ({ ...c, language: version.language, llmCallId: c.detector === 'llm' ? llmCallId : null })));
    if (meta === null) {
      meta = { ...detection.meta, llmCallId };
      primaryLlmCallId = llmCallId;
    }
  }

  const { id, created } = await deps.store.saveAnalysis(ctx, actor, {
    input,
    inputHash: inputHash(input),
    fibers,
    claims,
    meta: meta ?? {},
    llmCallId: primaryLlmCallId,
    listingId: opts.listingId,
  });
  const detail = deps.verifier ? await deps.verifier.verify(ctx, actor, id) : await deps.store.getDetail(ctx, id);
  if (!detail) throw new Error('không đọc lại được listing vừa lưu');
  return { detail, created };
}
