import { foldText, type Claim, type ClaimType, type ListingDetail } from '@cnqt/shared';

/**
 * Suy luận phục vụ màn hình Tổng quan, tính hoàn toàn từ dữ liệu phân tích đã có.
 * Đây là đánh giá SƠ BỘ theo câu chữ (độ cụ thể, tuyệt đối hoá, chứng nhận khai báo),
 * không thay cho thẩm định 3 nhánh hay quyết định của người rà soát.
 */

/** Nhãn đánh giá: "Tẩy xanh" | "Thiếu bằng chứng" | "Cụ thể" | "Có căn cứ". */
export const ASSESSMENTS = ['greenwash', 'no_evidence', 'specific', 'substantiated'] as const;
export type Assessment = (typeof ASSESSMENTS)[number];

/** Biến màu (token) cho từng nhãn. Đỏ chỉ dành cho "Tẩy xanh". */
export const ASSESSMENT_COLOR: Record<Assessment, string> = {
  greenwash: 'var(--color-red-pen)',
  no_evidence: 'var(--color-amber)',
  specific: 'var(--color-moss)',
  substantiated: 'var(--color-moss)',
};

/** Ngưỡng độ cụ thể: dưới LOW là mơ hồ, từ HIGH trở lên là cụ thể. */
export const SPECIFICITY_LOW = 0.3;
export const SPECIFICITY_HIGH = 0.6;

/** Cụm từ tuyệt đối hoá lợi ích môi trường (so khớp trên chuỗi đã bỏ dấu, chữ thường). */
const ABSOLUTE_RE =
  /(^|[^a-z0-9])(100 ?%|100 phan tram|hoan toan|tuyet doi|vo hai|khong gay hai|hanh tinh|trung hoa|totally|completely|fully|entirely|zero|harmless|planet|carbon neutral|climate neutral|climate positive|net zero)([^a-z0-9]|$)/;

export function isAbsoluteClaim(claim: Pick<Claim, 'text' | 'cues' | 'specificity'>): boolean {
  if (claim.specificity >= SPECIFICITY_HIGH) return false; // vd "100% cotton" có số liệu rõ
  return [claim.text, ...claim.cues].some((s) => ABSOLUTE_RE.test(foldText(s)));
}

export function assessClaim(claim: Pick<Claim, 'finalVerdict' | 'specificity'>): {
  assessment: Assessment;
  /** true khi nhãn đến từ thẩm định (finalVerdict), false khi chỉ là đánh giá sơ bộ. */
  verified: boolean;
} {
  switch (claim.finalVerdict) {
    case 'substantiated':
      return { assessment: 'substantiated', verified: true };
    case 'potentially_misleading':
      return { assessment: 'greenwash', verified: true };
    case 'insufficient_info':
      return { assessment: 'no_evidence', verified: true };
    default:
      if (claim.specificity >= SPECIFICITY_HIGH) return { assessment: 'specific', verified: false };
      if (claim.specificity < SPECIFICITY_LOW) return { assessment: 'greenwash', verified: false };
      return { assessment: 'no_evidence', verified: false };
  }
}

export type SpecificityLevel = 'low' | 'mid' | 'high';
export const specificityLevel = (s: number): SpecificityLevel =>
  s >= SPECIFICITY_HIGH ? 'high' : s < SPECIFICITY_LOW ? 'low' : 'mid';

/** Văn bản của trường nguồn mà span của claim tham chiếu tới. */
export function claimSourceText(listing: ListingDetail, claim: Claim): string | null {
  switch (claim.source) {
    case 'title':
      return listing.title;
    case 'description':
      return listing.description;
    case 'composition':
      return listing.composition;
    case 'bullet':
      return claim.sourceIndex === null ? null : (listing.bullets[claim.sourceIndex] ?? null);
    case 'badge':
      return claim.sourceIndex === null ? null : (listing.badges[claim.sourceIndex] ?? null);
  }
}

export interface Snippet {
  before: string;
  mark: string;
  after: string;
}

const SENTENCE_END = /[.!?…\n]/;

/**
 * Cắt câu chứa cụm claim để trích dẫn: [trước][cụm được tô][sau].
 * Câu dài hơn maxLen được rút gọn quanh cụm bằng dấu "…".
 */
export function sentenceSnippet(
  text: string | null,
  start: number,
  end: number,
  fallback: string,
  maxLen = 160,
): Snippet {
  if (!text || end <= start || end > text.length) return { before: '', mark: fallback, after: '' };

  let s = start;
  while (s > 0 && !SENTENCE_END.test(text[s - 1]!)) s--;
  let e = end;
  while (e < text.length && !SENTENCE_END.test(text[e]!)) e++;
  if (e < text.length && text[e] !== '\n') e++; // giữ dấu kết câu

  let before = text.slice(s, start).trimStart();
  const mark = text.slice(start, end);
  let after = text.slice(end, e).trimEnd();

  const room = Math.max(0, maxLen - mark.length);
  if (before.length + after.length > room) {
    const half = Math.floor(room / 2);
    const keepBefore = Math.min(before.length, Math.max(half, room - after.length));
    const keepAfter = Math.min(after.length, room - keepBefore);
    if (keepBefore < before.length)
      before = '…' + before.slice(before.length - keepBefore).replace(/^\S*\s/, '');
    if (keepAfter < after.length) after = after.slice(0, keepAfter).replace(/\s\S*$/, '') + '…';
  }
  return { before, mark, after };
}

export interface ClaimInsight {
  claim: Claim;
  listing: ListingDetail;
  assessment: Assessment;
  verified: boolean;
  absolute: boolean;
  snippet: Snippet;
  /** Điểm ưu tiên xem trước: càng cao càng đáng chú ý. */
  risk: number;
}

const ASSESSMENT_WEIGHT: Record<Assessment, number> = {
  greenwash: 3,
  no_evidence: 2,
  specific: 0.5,
  substantiated: 0,
};

export function buildInsights(listings: ListingDetail[]): ClaimInsight[] {
  const out: ClaimInsight[] = [];
  for (const listing of listings) {
    const hasCert = listing.certifications.length > 0;
    for (const claim of listing.claims) {
      const { assessment, verified } = assessClaim(claim);
      const absolute = isAbsoluteClaim(claim);
      const risk =
        ASSESSMENT_WEIGHT[assessment] +
        (1 - claim.specificity) +
        (absolute ? 1.5 : 0) +
        (hasCert ? 0 : 0.3) +
        claim.confidence * 0.2;
      out.push({
        claim,
        listing,
        assessment,
        verified,
        absolute,
        risk,
        snippet: sentenceSnippet(claimSourceText(listing, claim), claim.spanStart, claim.spanEnd, claim.text),
      });
    }
  }
  return out.sort((a, b) => b.risk - a.risk);
}

export function countBy<T extends string>(items: { assessment: T }[], keys: readonly T[]): Record<T, number> {
  const res = Object.fromEntries(keys.map((k) => [k, 0])) as Record<T, number>;
  for (const i of items) res[i.assessment]++;
  return res;
}

export interface DistributionSegment {
  assessment: Assessment;
  verified: boolean;
  count: number;
}

/** Phân bố theo nhãn; mỗi nhãn tách phần đã thẩm định (đặc) và sơ bộ (sọc chéo). */
export function distribution(
  insights: Pick<ClaimInsight, 'assessment' | 'verified'>[],
): DistributionSegment[] {
  const segs: DistributionSegment[] = [];
  for (const a of ASSESSMENTS) {
    for (const verified of [true, false]) {
      const count = insights.filter((i) => i.assessment === a && i.verified === verified).length;
      if (count > 0) segs.push({ assessment: a, verified, count });
    }
  }
  return segs;
}

/** Tên hiển thị của thương hiệu: "Demo Brand (Lumi Threads)" → "Lumi Threads". */
export function brandName(tenantName: string): string {
  const m = /\(([^()]+)\)\s*$/.exec(tenantName);
  return (m?.[1] ?? tenantName).trim();
}

/** Chữ viết tắt cho avatar: "Lumi Threads" → "LT". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /\p{L}|\p{N}/u.test(w));
  const letters = words.slice(0, 2).map((w) => w.match(/[\p{L}\p{N}]/u)?.[0] ?? '');
  return letters.join('').toUpperCase() || '?';
}

/** "C1_generic" → "C1". */
export const claimTypeCode = (t: ClaimType) => t.slice(0, 2);

/** Khớp tìm kiếm không dấu trên nhiều trường. */
export function matchesQuery(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = foldText(query);
  if (!q) return true;
  return fields.some((f) => (f ? foldText(f).includes(q) : false));
}
