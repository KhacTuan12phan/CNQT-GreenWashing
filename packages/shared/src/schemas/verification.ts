import { z } from 'zod';
import { JURISDICTIONS, RULE_SOURCES, VERDICTS, VERIFY_BRANCHES } from '../enums';

/**
 * Ai đã đưa ra kết luận của một dòng thẩm định:
 *  - rule: luật tất định (nhánh a, b)
 *  - llm: LLM giám khảo (nhánh c)
 *  - heuristic: bộ luật dự phòng của nhánh c khi không gọi được LLM
 */
export const VERIFICATION_JUDGES = ['rule', 'llm', 'heuristic'] as const;
export type VerificationJudge = (typeof VERIFICATION_JUDGES)[number];

/** Cách truy xuất rule cho nhánh pháp lý: hybrid = BM25 + pgvector, bm25 = chỉ BM25 (thiếu embedding / ML service). */
export const RETRIEVAL_MODES = ['hybrid', 'bm25'] as const;
export type RetrievalMode = (typeof RETRIEVAL_MODES)[number];

/**
 * Mã lý do (để giao diện dịch), theo nhánh:
 *  attribute:      within_tau, exceeds_tau, present, absent, composition_missing, share_missing,
 *                  bamboo_rayon, synthetic_majority
 *  certification:  valid, scheme_unknown, license_missing, license_not_found, status_invalid, expired,
 *                  holder_mismatch, scope_mismatch, covered, no_certificate
 *  legal:          judged, citation_invalid, no_rules, no_basis, rule_not_retrieved
 */
export const VERIFICATION_REASONS = [
  'within_tau',
  'exceeds_tau',
  'present',
  'absent',
  'composition_missing',
  'share_missing',
  'bamboo_rayon',
  'synthetic_majority',
  'valid',
  'scheme_unknown',
  'license_missing',
  'license_not_found',
  'status_invalid',
  'expired',
  'holder_mismatch',
  'scope_mismatch',
  'covered',
  'no_certificate',
  'judged',
  'citation_invalid',
  'no_rules',
  'no_basis',
  'rule_not_retrieved',
] as const;
export type VerificationReason = (typeof VERIFICATION_REASONS)[number];

export const ruleRefSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  title: z.string(),
  articleRef: z.string(),
  source: z.enum(RULE_SOURCES),
  jurisdiction: z.enum(JURISDICTIONS),
  sourceUrl: z.string().nullable(),
});
export type RuleRef = z.infer<typeof ruleRefSchema>;

export const retrievedRuleSchema = ruleRefSchema.extend({
  /** Điểm RRF sau khi gộp. */
  score: z.number(),
  /** Nguồn đã đưa rule vào tập truy xuất. */
  via: z.array(z.enum(['bm25', 'dense'])),
});
export type RetrievedRule = z.infer<typeof retrievedRuleSchema>;

export const verificationSchema = z.object({
  id: z.uuid(),
  /** null = kết quả ở cấp sản phẩm (vd chứng nhận khai báo không gắn với claim nào). */
  claimId: z.uuid().nullable(),
  branch: z.enum(VERIFY_BRANCHES),
  verdict: z.enum(VERDICTS),
  judge: z.enum(VERIFICATION_JUDGES),
  reason: z.enum(VERIFICATION_REASONS),
  /** Giải thích ngắn (tiếng Việt) cho người rà soát; không phải kết luận pháp lý. */
  rationale: z.string().nullable(),
  confidence: z.number().min(0).max(1).nullable(),
  /** Nhánh (a): Δf = s_claim − s_stated (điểm %), và ngưỡng τ đã dùng. */
  deltaF: z.number().nullable(),
  tau: z.number().nullable(),
  /** Nhánh (c): rule được trích (luôn nằm trong `retrieved`) và tập rule đã truy xuất. */
  rule: ruleRefSchema.nullable(),
  retrieved: z.array(retrievedRuleSchema),
  citationValid: z.boolean().nullable(),
  evidence: z.record(z.string(), z.unknown()),
});
export type Verification = z.infer<typeof verificationSchema>;

export const verificationMetaSchema = z.object({
  /** Bộ giám khảo nhánh pháp lý đã dùng. */
  judge: z.enum(['llm', 'heuristic']).optional(),
  model: z.string().nullable().optional(),
  /** Lý do dùng bộ luật dự phòng thay cho LLM. */
  fallbackReason: z.string().nullable().optional(),
  retrieval: z.enum(RETRIEVAL_MODES).optional(),
  /** Lý do không dùng được tìm kiếm vector. */
  retrievalNote: z.string().nullable().optional(),
  llmCallId: z.uuid().nullable().optional(),
  jurisdictions: z.array(z.enum(JURISDICTIONS)).optional(),
  topK: z.number().int().optional(),
  tau: z.number().optional(),
  durationMs: z.number().int().optional(),
  version: z.string().optional(),
});
export type VerificationMeta = z.infer<typeof verificationMetaSchema>;
