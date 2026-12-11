/**
 * Nhánh (c) - neo quy tắc pháp lý: truy xuất lai (BM25 + vector, gộp RRF) theo từng khu vực pháp lý,
 * và bộ luật dự phòng khi không gọi được LLM giám khảo. Cả hai chỉ được trích rule trong tập đã truy xuất
 * (DB cũng ép điều này bằng ràng buộc legal_citation_in_retrieved).
 */
import type { ClaimType, Jurisdiction, Verdict } from '../enums';
import type { VerificationReason } from '../schemas/verification';
import { foldText, phraseRegExp } from '../text';
import type { BranchFinding, ClaimForVerification } from './branches';
import { buildBm25Index, reciprocalRankFusion } from './bm25';

export interface RuleDoc {
  id: string;
  code: string;
  title: string;
  body: string;
  articleRef: string;
  jurisdiction: Jurisdiction;
  claimTypes: ClaimType[];
}

/** Từ khoá mở rộng theo loại claim: giúp BM25 (tiếng Anh) tìm được rule cho claim tiếng Việt. */
const TYPE_TERMS: Record<ClaimType, string> = {
  C1_generic:
    'generic environmental claim eco-friendly green sustainable general environmental benefit unqualified',
  C2_material: 'material fiber fibre content recycled organic composition attribute',
  C3_certification: 'certification scheme sustainability label seal logo third-party',
  C4_climate: 'climate carbon neutral emissions offsetting greenhouse gas',
  C5_end_of_life: 'recyclable biodegradable compostable degradable durability end of life',
  C6_collection: 'collection product range line whole product aspect',
};

export function buildRetrievalQuery(
  claim: Pick<ClaimForVerification, 'type' | 'text' | 'targetFiber' | 'targetQualifier' | 'cues'>,
): string {
  return [claim.text, TYPE_TERMS[claim.type], claim.targetQualifier, claim.targetFiber, ...claim.cues]
    .filter(Boolean)
    .join(' ');
}

export interface RetrievalHit {
  id: string;
  score: number;
  via: ('bm25' | 'dense')[];
}

/**
 * Truy xuất top-k rule cho MỖI khu vực pháp lý: lọc rule áp dụng cho loại claim, xếp hạng BM25 và
 * (nếu có) xếp hạng vector, gộp bằng RRF. `dense` là danh sách id rule theo khoảng cách cosine tăng dần.
 */
export function retrieveRules(args: {
  rules: RuleDoc[];
  claimType: ClaimType;
  query: string;
  jurisdictions: readonly Jurisdiction[];
  topK: number;
  dense?: string[] | null;
}): RetrievalHit[] {
  const out: RetrievalHit[] = [];
  for (const j of args.jurisdictions) {
    const pool = args.rules.filter((r) => r.jurisdiction === j && r.claimTypes.includes(args.claimType));
    if (pool.length === 0) continue;
    const ids = new Set(pool.map((r) => r.id));
    const bm25 = buildBm25Index(pool.map((r) => ({ id: r.id, text: `${r.title} ${r.title} ${r.body}` })))
      .search(args.query, pool.length)
      .map((h) => h.id);
    const dense = (args.dense ?? []).filter((id) => ids.has(id));
    const fused = reciprocalRankFusion(dense.length > 0 ? [bm25, dense] : [bm25]);
    // Rule không khớp từ nào và không có vector vẫn có thể liên quan (đã lọc theo loại claim): xếp cuối
    const ranked = [
      ...fused.map((f) => f.id),
      ...pool.map((r) => r.id).filter((id) => !fused.some((f) => f.id === id)),
    ];
    for (const id of ranked.slice(0, args.topK)) {
      const via: ('bm25' | 'dense')[] = [];
      if (bm25.includes(id)) via.push('bm25');
      if (dense.includes(id)) via.push('dense');
      out.push({ id, score: fused.find((f) => f.id === id)?.score ?? 0, via });
    }
  }
  return out;
}

export interface LegalJudgement {
  verdict: Verdict;
  ruleCode: string | null;
  reason: VerificationReason;
  rationale: string;
  confidence: number | null;
}

const OFFSET_RE = phraseRegExp([
  'carbon neutral',
  'climate neutral',
  'co2 neutral',
  'net zero',
  'carbon offset',
  'offset',
  'offsetting',
  'offsets',
  'trung hoa carbon',
  'trung hoa khi hau',
  'bu dap',
  'bu tru carbon',
]);

interface Scenario {
  applies: boolean;
  codes: string[];
  rationale: string;
}

/**
 * Bộ luật dự phòng của nhánh (c): các tình huống tẩy xanh điển hình, mỗi tình huống có danh sách rule ưu tiên.
 * Chỉ trích rule đầu tiên CÓ trong tập truy xuất; không có tình huống nào khớp → "chưa đủ thông tin".
 * Không bao giờ kết luận "có căn cứ" (việc đó cần LLM giám khảo hoặc con người).
 */
export function heuristicLegalJudgement(
  claim: ClaimForVerification,
  retrievedCodes: string[],
  findings: Pick<BranchFinding, 'branch' | 'verdict' | 'reason'>[],
): LegalJudgement {
  if (retrievedCodes.length === 0) {
    return {
      verdict: 'insufficient_info',
      ruleCode: null,
      reason: 'no_rules',
      rationale: 'Không truy xuất được quy tắc nào cho loại tuyên bố này.',
      confidence: null,
    };
  }
  const text = foldText([claim.text, ...claim.cues].join(' '));
  const attr = findings.find((f) => f.branch === 'attribute');
  const certs = findings.filter((f) => f.branch === 'certification');
  const certReason = (r: VerificationReason) => certs.some((c) => c.reason === r);

  const scenarios: Scenario[] = [
    {
      applies: claim.type === 'C4_climate' && OFFSET_RE.test(text),
      codes: ['EU-UCPD-ANNEXI-4c', 'UK-CMA-GCC-OFFSET', 'US-FTC-260.5'],
      rationale: 'Tuyên bố trung hoà/giảm tác động khí hậu dựa trên bù trừ carbon.',
    },
    {
      applies: claim.type === 'C1_generic' && claim.specificity < 0.5,
      codes: ['EU-UCPD-ANNEXI-4a', 'US-FTC-260.4(b)', 'UK-CMA-GCC-P2', 'EU-UCPD-ART2-q'],
      rationale: 'Tuyên bố môi trường chung chung, không nêu cụ thể lợi ích hay căn cứ.',
    },
    {
      applies: claim.type === 'C6_collection' && claim.specificity < 0.5,
      codes: ['UK-CMA-GCC-RANGE', 'EU-UCPD-ANNEXI-4b', 'UK-CMA-GCC-P3', 'UK-CMA-GCC-P2'],
      rationale: 'Tên bộ sưu tập "xanh" nhưng không nêu tiêu chí nào khiến sản phẩm thuộc bộ sưu tập này.',
    },
    {
      applies: claim.type === 'C2_material' && attr?.reason === 'bamboo_rayon',
      codes: ['US-FTC-303.7-BAMBOO', 'US-FTC-303.7', 'US-FTC-303.6', 'EU-UCPD-ART6-1b', 'UK-CMA-GCC-P1'],
      rationale: 'Gọi sợi viscose/rayon tái sinh từ tre là "tre".',
    },
    {
      applies: claim.type === 'C2_material' && attr?.verdict === 'potentially_misleading',
      codes: [
        ...(claim.shareImplied ? ['EU-UCPD-ANNEXI-4b'] : []),
        ...(claim.targetQualifier === 'recycled' ? ['US-FTC-260.13(c)', 'UK-CMA-GCC-RECYCLE'] : []),
        'US-FTC-260.3(c)',
        'EU-UCPD-ART6-1b',
        'UK-CMA-GCC-P1',
      ],
      rationale: 'Tỷ lệ thuộc tính tuyên bố cao hơn thành phần khai báo trên nhãn.',
    },
    {
      applies: claim.type === 'C3_certification' && certReason('scheme_unknown'),
      codes: ['EU-UCPD-ANNEXI-2a', 'US-FTC-260.6(d)', 'UK-CMA-GCC-LOGOS', 'US-FTC-260.6(a)'],
      rationale: 'Nhãn/chứng nhận không thuộc hệ thống chứng nhận nào được nhận diện.',
    },
    {
      applies:
        (claim.type === 'C3_certification' || claim.type === 'C2_material') &&
        (certReason('status_invalid') ||
          certReason('expired') ||
          certReason('license_not_found') ||
          certReason('scope_mismatch')),
      codes: ['UK-CMA-GCC-LOGOS', 'US-FTC-260.6(a)', 'EU-UCPD-ART6-1b', 'UK-CMA-GCC-P6', 'UK-CMA-GCC-P1'],
      rationale:
        'Chứng nhận viện dẫn không hợp lệ, hết hạn, không tra được hoặc không phủ thuộc tính được tuyên bố.',
    },
    {
      applies: claim.type === 'C5_end_of_life' && attr?.reason === 'synthetic_majority',
      codes: ['US-FTC-260.8', 'US-FTC-260.7', 'EU-UCPD-ART6-1b', 'UK-CMA-GCC-P5'],
      rationale: 'Tuyên bố phân huỷ/ủ phân cho sản phẩm chủ yếu là sợi tổng hợp.',
    },
  ];

  for (const s of scenarios) {
    if (!s.applies) continue;
    const code = s.codes.find((c) => retrievedCodes.includes(c));
    if (code)
      return {
        verdict: 'potentially_misleading',
        ruleCode: code,
        reason: 'judged',
        rationale: s.rationale,
        confidence: null,
      };
    return {
      verdict: 'insufficient_info',
      ruleCode: null,
      reason: 'rule_not_retrieved',
      rationale: `${s.rationale} Rule phù hợp không nằm trong tập truy xuất nên không trích dẫn.`,
      confidence: null,
    };
  }
  return {
    verdict: 'insufficient_info',
    ruleCode: null,
    reason: 'no_basis',
    rationale: 'Bộ luật dự phòng không đủ căn cứ để kết luận; cần LLM giám khảo hoặc người rà soát.',
    confidence: null,
  };
}
