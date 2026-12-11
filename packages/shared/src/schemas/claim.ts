import { z } from 'zod';
import { CLAIM_SOURCES, CLAIM_TYPES, CONTENT_LANGUAGES, FIBER_FAMILIES, JOB_STATUSES, VERDICTS, type ContentLanguage } from '../enums';
import { displayLanguage } from '../language';
import { listingTranslationsSchema } from './listing';
import { paginationQuerySchema } from './common';
import { verificationMetaSchema, verificationSchema } from './verification';

export const CLAIM_QUALIFIERS = ['recycled', 'organic'] as const;
export type ClaimQualifier = (typeof CLAIM_QUALIFIERS)[number];

/** Bộ phát hiện đã sinh ra claim. */
export const CLAIM_DETECTORS = ['llm', 'heuristic'] as const;
export type ClaimDetector = (typeof CLAIM_DETECTORS)[number];

/** Chế độ chọn bộ phát hiện (biến môi trường CLAIM_DETECTOR). */
export const CLAIM_DETECTOR_MODES = ['auto', 'heuristic', 'llm'] as const;
export type ClaimDetectorMode = (typeof CLAIM_DETECTOR_MODES)[number];

/**
 * Một tuyên bố xanh đã phát hiện. span tính trên văn bản của trường nguồn
 * (title / description / bullets[sourceIndex] / badges[sourceIndex]), đơn vị UTF-16 như String.slice.
 */
export const detectedClaimSchema = z.object({
  type: z.enum(CLAIM_TYPES),
  source: z.enum(CLAIM_SOURCES),
  sourceIndex: z.number().int().nonnegative().nullable(),
  text: z.string(),
  spanStart: z.number().int().nonnegative(),
  spanEnd: z.number().int().nonnegative(),
  /** 0 = rất mơ hồ ("eco-friendly"), 1 = cụ thể, định lượng, kiểm chứng được. */
  specificity: z.number().min(0).max(1),
  /** Sợi được claim nhắc tới (tên chuẩn hoá), vd "polyester"; "bamboo" giữ nguyên để phản ánh cách quảng bá. */
  targetFiber: z.string().nullable(),
  targetQualifier: z.enum(CLAIM_QUALIFIERS).nullable(),
  /** s_claim: tỷ lệ % claim nêu hoặc ngụ ý. */
  claimedSharePct: z.number().min(0).max(100).nullable(),
  /** true khi claim không ghi % nhưng ngụ ý toàn bộ sản phẩm (claimedSharePct = 100). */
  shareImplied: z.boolean(),
  cues: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  rationale: z.string().nullable(),
  detector: z.enum(CLAIM_DETECTORS),
});
export type DetectedClaim = z.infer<typeof detectedClaimSchema>;

export const claimSchema = detectedClaimSchema.extend({
  id: z.uuid(),
  /** Ngôn ngữ của bản văn bản chứa claim (span tính trên bản đó). */
  language: z.enum(CONTENT_LANGUAGES),
  finalVerdict: z.enum(VERDICTS).nullable(),
  needsReview: z.boolean(),
});
export type Claim = z.infer<typeof claimSchema>;

export const FIBER_PARTS = ['shell', 'lining', 'filling', 'trim'] as const;

export const fiberComponentSchema = z.object({
  ord: z.number().int(),
  part: z.enum(FIBER_PARTS).nullable(),
  rawToken: z.string(),
  fiber: z.string(),
  family: z.enum(FIBER_FAMILIES),
  isRecycled: z.boolean(),
  isOrganic: z.boolean(),
  sharePct: z.number().nullable(),
  bambooMarketing: z.boolean(),
});

export const FIBER_WARNING_CODES = [
  'empty',
  'sum_not_100',
  'missing_share',
  'unknown_fiber',
  'bamboo_unqualified',
  'share_out_of_range',
] as const;

export const fiberWarningSchema = z.object({
  code: z.enum(FIBER_WARNING_CODES),
  part: z.enum(FIBER_PARTS).nullable().optional(),
  total: z.number().optional(),
  token: z.string().optional(),
});

export const fiberAnalysisSchema = z.object({
  components: z.array(fiberComponentSchema),
  totals: z.array(z.object({ part: z.enum(FIBER_PARTS).nullable(), total: z.number() })),
  warnings: z.array(fiberWarningSchema),
});
export type FiberAnalysis = z.infer<typeof fiberAnalysisSchema>;

export const listingCertificationSchema = z.object({
  id: z.uuid(),
  rawLabel: z.string(),
  licenseNo: z.string().nullable(),
  /** Claim C3 trong văn bản đã sinh ra dòng này (null = người bán khai báo trực tiếp). */
  claimId: z.uuid().nullable(),
});

export const listingAssetSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['product', 'certificate']),
  url: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
});

export const analysisMetaSchema = z.object({
  mode: z.enum(CLAIM_DETECTOR_MODES).optional(),
  detector: z.enum(CLAIM_DETECTORS).optional(),
  model: z.string().nullable().optional(),
  llmCallId: z.uuid().nullable().optional(),
  /** Lý do dùng heuristic thay cho LLM (thiếu API key, lỗi gọi, output không hợp lệ…). */
  fallbackReason: z.string().nullable().optional(),
  /** Số claim LLM trả về bị loại vì trích dẫn không khớp nguyên văn. */
  droppedClaims: z.number().int().optional(),
  parserVersion: z.string().optional(),
  durationMs: z.number().int().optional(),
});
export type AnalysisMeta = z.infer<typeof analysisMetaSchema>;

export const listingDetailSchema = z.object({
  id: z.uuid(),
  externalId: z.string().nullable(),
  sellerExternalId: z.string().nullable(),
  /** Ngôn ngữ gốc của title/description/bullets/badges. */
  language: z.enum(CONTENT_LANGUAGES),
  /** Các ngôn ngữ có nội dung (gốc + bản dịch). */
  languages: z.array(z.enum(CONTENT_LANGUAGES)),
  translations: listingTranslationsSchema,
  title: z.string(),
  description: z.string(),
  bullets: z.array(z.string()),
  badges: z.array(z.string()),
  composition: z.string(),
  price: z.number().nullable(),
  currency: z.string(),
  brand: z.string().nullable(),
  category: z.string().nullable(),
  reviewCount: z.number().nullable(),
  estRevenue: z.number().nullable(),
  status: z.enum(JOB_STATUSES),
  isSynthetic: z.boolean(),
  createdAt: z.string(),
  analyzedAt: z.string().nullable(),
  analysis: analysisMetaSchema,
  /** G3: thời điểm thẩm định ba nhánh gần nhất và siêu dữ liệu (bộ giám khảo, cách truy xuất…). */
  verifiedAt: z.string().nullable(),
  verification: verificationMetaSchema,
  verifications: z.array(verificationSchema),
  fibers: fiberAnalysisSchema,
  claims: z.array(claimSchema),
  certifications: z.array(listingCertificationSchema),
  assets: z.array(listingAssetSchema),
});
export type ListingDetail = z.infer<typeof listingDetailSchema>;

/** Nội dung của một sản phẩm theo ngôn ngữ hiển thị (locale của URL; thiếu bản dịch → ngôn ngữ gốc). */
export interface LocalizedListing {
  language: ContentLanguage;
  /** true khi locale không có bản dịch và đang hiển thị ngôn ngữ gốc. */
  fallback: boolean;
  title: string;
  description: string;
  bullets: string[];
  badges: string[];
  claims: Claim[];
}

export function localizeListing(
  d: Pick<ListingDetail, 'language' | 'languages' | 'translations' | 'title' | 'description' | 'bullets' | 'badges' | 'claims'>,
  locale: string,
): LocalizedListing {
  const language = displayLanguage(d, locale);
  const text = language === d.language ? d : (d.translations[language] ?? d);
  return {
    language,
    fallback: language !== locale,
    title: text.title,
    description: text.description,
    bullets: text.bullets,
    badges: text.badges,
    claims: d.claims.filter((c) => c.language === language),
  };
}

/**
 * Bản chi tiết đã đổi sang ngôn ngữ hiển thị: title/description/bullets/badges của bản đó, chỉ giữ claim
 * và kết quả thẩm định của bản đó (kết quả cấp sản phẩm luôn giữ). Các component cũ dùng được nguyên.
 */
export type LocalizedListingDetail = ListingDetail & { displayLanguage: ContentLanguage; fallback: boolean };

export function localizeListingDetail(d: ListingDetail, locale: string): LocalizedListingDetail {
  const l = localizeListing(d, locale);
  const ids = new Set(l.claims.map((c) => c.id));
  return {
    ...d,
    title: l.title,
    description: l.description,
    bullets: l.bullets,
    badges: l.badges,
    claims: l.claims,
    verifications: d.verifications.filter((v) => v.claimId === null || ids.has(v.claimId)),
    displayLanguage: l.language,
    fallback: l.fallback,
  };
}

export const listingSummarySchema = z.object({
  id: z.uuid(),
  externalId: z.string().nullable(),
  language: z.enum(CONTENT_LANGUAGES),
  languages: z.array(z.enum(CONTENT_LANGUAGES)),
  /** Ngôn ngữ của title/claimCount/claimTypes trong bản tóm tắt này (theo query `lang`). */
  displayLanguage: z.enum(CONTENT_LANGUAGES),
  title: z.string(),
  brand: z.string().nullable(),
  category: z.string().nullable(),
  status: z.enum(JOB_STATUSES),
  isSynthetic: z.boolean(),
  createdAt: z.string(),
  analyzedAt: z.string().nullable(),
  claimCount: z.number().int(),
  claimTypes: z.array(z.enum(CLAIM_TYPES)),
});
export type ListingSummary = z.infer<typeof listingSummarySchema>;

export const listingListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(200).optional(),
  status: z.enum(JOB_STATUSES).optional(),
  claimType: z.enum(CLAIM_TYPES).optional(),
  /** Ngôn ngữ hiển thị (locale web). Bỏ trống → ngôn ngữ gốc của từng sản phẩm. */
  lang: z.enum(CONTENT_LANGUAGES).optional(),
});
export type ListingListQuery = z.infer<typeof listingListQuerySchema>;

export const listingListResponseSchema = z.object({
  items: z.array(listingSummarySchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});
export type ListingListResponse = z.infer<typeof listingListResponseSchema>;
