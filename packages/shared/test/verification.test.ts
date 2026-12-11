import { describe, expect, it } from 'vitest';
import {
  aggregateVerdicts,
  buildBm25Index,
  buildRetrievalQuery,
  checkCertification,
  checkClaimCoverage,
  extractLicenseNo,
  heuristicLegalJudgement,
  linkCertificationClaim,
  matchScheme,
  parseFiberComposition,
  reciprocalRankFusion,
  retrieveRules,
  tokenize,
  verifyAttribute,
  type ClaimForVerification,
  type RegistryRecord,
  type RuleDoc,
  type SchemeInfo,
} from '../src';

const claim = (over: Partial<ClaimForVerification>): ClaimForVerification => ({
  id: 'c1',
  type: 'C2_material',
  text: 'recycled polyester',
  specificity: 0.5,
  targetFiber: 'polyester',
  targetQualifier: 'recycled',
  claimedSharePct: 100,
  shareImplied: true,
  cues: [],
  ...over,
});

const fibers = (s: string) => parseFiberComposition(s).components;

describe('nhánh (a) nhất quán thuộc tính', () => {
  it('Δf vượt τ → có khả năng gây hiểu lầm', () => {
    const r = verifyAttribute(claim({}), fibers('40% recycled polyester, 60% polyester'), 3);
    expect(r).toMatchObject({ verdict: 'potentially_misleading', reason: 'exceeds_tau', deltaF: 60, tau: 3 });
    expect(r?.evidence).toMatchObject({ sClaim: 100, sStated: 40 });
  });

  it('Δf trong ngưỡng τ → có căn cứ', () => {
    const r = verifyAttribute(claim({ claimedSharePct: 70, shareImplied: false }), fibers('68% recycled polyester, 32% cotton'), 3);
    expect(r).toMatchObject({ verdict: 'substantiated', reason: 'within_tau', deltaF: 2 });
  });

  it('claim "có chứa" không ghi % chỉ cần thành phần có mặt', () => {
    const c = claim({ claimedSharePct: null, shareImplied: false });
    expect(verifyAttribute(c, fibers('20% recycled polyester, 80% cotton'), 3)?.reason).toBe('present');
    expect(verifyAttribute(c, fibers('100% cotton'), 3)).toMatchObject({ verdict: 'potentially_misleading', reason: 'absent' });
  });

  it('thiếu nhãn thành phần hoặc thiếu % → chưa đủ thông tin', () => {
    expect(verifyAttribute(claim({}), [], 3)?.reason).toBe('composition_missing');
    expect(verifyAttribute(claim({}), fibers('recycled polyester, elastane'), 3)?.reason).toBe('share_missing');
  });

  it('"bamboo" thực chất là viscose → gây hiểu lầm', () => {
    const r = verifyAttribute(claim({ targetFiber: 'bamboo', targetQualifier: null }), fibers('95% bamboo, 5% elastane'), 3);
    expect(r).toMatchObject({ verdict: 'potentially_misleading', reason: 'bamboo_rayon' });
  });

  it('phân huỷ sinh học nhưng chủ yếu sợi tổng hợp', () => {
    const c = claim({ type: 'C5_end_of_life', text: 'biodegradable', targetFiber: null, targetQualifier: null, claimedSharePct: null });
    expect(verifyAttribute(c, fibers('80% polyester, 20% cotton'), 3)).toMatchObject({ reason: 'synthetic_majority' });
    expect(verifyAttribute(c, fibers('100% cotton'), 3)).toBeNull();
  });

  it('claim không liên quan tới sợi → không áp dụng', () => {
    expect(verifyAttribute(claim({ type: 'C1_generic', targetFiber: null, targetQualifier: null }), fibers('100% cotton'), 3)).toBeNull();
  });
});

const schemes: SchemeInfo[] = [
  { id: 's-gots', code: 'GOTS', name: 'Global Organic Textile Standard', aliases: ['GOTS', 'GOTS certified'], covers: ['organic_fiber'] },
  { id: 's-otx', code: 'OEKO_TEX_100', name: 'OEKO-TEX STANDARD 100', aliases: ['OEKO-TEX', 'OEKO-TEX Standard 100'], covers: ['chemical_safety'] },
];
const rec = (over: Partial<RegistryRecord>): RegistryRecord => ({
  schemeId: 's-gots',
  licenseNo: 'DEMO-GOTS-0001',
  holderName: 'Lumi Threads Manufacturing Co. (demo)',
  scope: null,
  status: 'valid',
  validFrom: '2026-01-01',
  validTo: '2027-12-31',
  isDemo: true,
  tenantOwned: false,
  ...over,
});
const certCtx = (registry: RegistryRecord[], brand: string | null = 'Lumi Threads') => ({
  schemes,
  registry,
  brand,
  today: '2026-12-11',
  claimId: null,
});

describe('nhánh (b) chứng nhận', () => {
  it('khớp hệ thống theo alias dài nhất và tách số giấy phép từ nhãn', () => {
    expect(matchScheme('OEKO-TEX® Standard 100 certified', schemes)?.code).toBe('OEKO_TEX_100');
    expect(matchScheme('Eco Certified', schemes)).toBeNull();
    expect(extractLicenseNo({ rawLabel: 'GOTS DEMO-GOTS-0001', licenseNo: null })).toBe('DEMO-GOTS-0001');
    expect(extractLicenseNo({ rawLabel: 'GOTS', licenseNo: ' X-1 ' })).toBe('X-1');
    expect(extractLicenseNo({ rawLabel: 'OEKO-TEX Standard 100', licenseNo: null })).toBeNull();
    expect(extractLicenseNo({ rawLabel: 'GRS (CU 1234567)', licenseNo: null })).toBe('1234567');
  });

  it('các trường hợp không hợp lệ', () => {
    const c = (label: string, licenseNo: string | null) => ({ id: 'lc', rawLabel: label, licenseNo, claimId: null });
    expect(checkCertification(c('EcoChoice Verified', null), certCtx([])).finding.reason).toBe('scheme_unknown');
    expect(checkCertification(c('GOTS', null), certCtx([])).finding.reason).toBe('license_missing');
    expect(checkCertification(c('GOTS', 'GOTS-99887'), certCtx([rec({})])).finding).toMatchObject({
      verdict: 'potentially_misleading',
      reason: 'license_not_found',
    });
    expect(checkCertification(c('GOTS', 'demo-gots-0001'), certCtx([rec({ status: 'withdrawn' })])).finding.reason).toBe('status_invalid');
    expect(checkCertification(c('GOTS', 'DEMO-GOTS-0001'), certCtx([rec({ validTo: '2026-01-31' })])).finding.reason).toBe('expired');
    expect(checkCertification(c('GOTS', 'DEMO-GOTS-0001'), certCtx([rec({})], 'Nova Basics')).finding.reason).toBe('holder_mismatch');
  });

  it('chứng nhận hợp lệ và phạm vi phủ thuộc tính', () => {
    const gots = checkCertification({ id: 'a', rawLabel: 'GOTS', licenseNo: 'DEMO-GOTS-0001', claimId: null }, certCtx([rec({})]));
    expect(gots).toMatchObject({ usable: true, finding: { verdict: 'substantiated', reason: 'valid' } });
    const otx = checkCertification(
      { id: 'b', rawLabel: 'OEKO-TEX Standard 100', licenseNo: 'DEMO-OTX-0601', claimId: null },
      certCtx([rec({ schemeId: 's-otx', licenseNo: 'DEMO-OTX-0601' })]),
    );
    const organic = claim({ targetFiber: 'cotton', targetQualifier: 'organic' });
    expect(checkClaimCoverage(organic, [gots])?.reason).toBe('covered');
    expect(checkClaimCoverage(organic, [otx])).toMatchObject({ verdict: 'potentially_misleading', reason: 'scope_mismatch' });
    expect(checkClaimCoverage(organic, [])?.reason).toBe('no_certificate');
    expect(checkClaimCoverage(claim({ type: 'C1_generic', targetQualifier: null }), [gots])).toBeNull();
  });

  it('gắn dòng chứng nhận với claim C3 cùng văn bản', () => {
    const c3 = claim({ id: 'c3', type: 'C3_certification', text: 'GOTS certified' });
    expect(linkCertificationClaim({ id: 'x', rawLabel: 'GOTS', licenseNo: null, claimId: null }, [c3])).toBe('c3');
    expect(linkCertificationClaim({ id: 'x', rawLabel: 'FSC', licenseNo: null, claimId: null }, [c3])).toBeNull();
  });
});

describe('gộp kết quả', () => {
  it('bất đồng giữa các nhánh → cần rà soát', () => {
    expect(aggregateVerdicts([])).toEqual({ finalVerdict: null, needsReview: false, disagreement: false });
    expect(aggregateVerdicts([{ verdict: 'substantiated' }, { verdict: 'substantiated' }])).toMatchObject({
      finalVerdict: 'substantiated',
      needsReview: false,
    });
    expect(aggregateVerdicts([{ verdict: 'substantiated' }, { verdict: 'insufficient_info' }])).toMatchObject({
      finalVerdict: 'insufficient_info',
      needsReview: false,
    });
    expect(aggregateVerdicts([{ verdict: 'substantiated' }, { verdict: 'potentially_misleading' }])).toEqual({
      finalVerdict: 'potentially_misleading',
      needsReview: true,
      disagreement: true,
    });
    expect(aggregateVerdicts([{ verdict: 'insufficient_info', citationValid: false }]).needsReview).toBe(true);
  });
});

const rules: RuleDoc[] = [
  { id: 'r1', code: 'EU-UCPD-ANNEXI-4c', title: 'Climate-neutral claims based on offsetting', body: 'Claims that a product has a neutral, reduced or positive impact on the environment in terms of greenhouse gas emissions based on the offsetting of emissions are prohibited.', articleRef: 'Annex I 4c', jurisdiction: 'EU', claimTypes: ['C4_climate'] },
  { id: 'r2', code: 'EU-UCPD-ART6-2d', title: 'Claims about future environmental performance', body: 'Future environmental performance claims require an implementation plan.', articleRef: 'Art 6(2)(d)', jurisdiction: 'EU', claimTypes: ['C4_climate'] },
  { id: 'r3', code: 'US-FTC-260.5', title: 'Carbon offset claims', body: 'Marketers should have competent and reliable scientific evidence to support carbon offset claims.', articleRef: '16 CFR 260.5', jurisdiction: 'US', claimTypes: ['C4_climate'] },
  { id: 'r4', code: 'EU-UCPD-ANNEXI-4a', title: 'Generic environmental claim', body: 'Generic environmental claims without recognised excellent environmental performance.', articleRef: 'Annex I 4a', jurisdiction: 'EU', claimTypes: ['C1_generic'] },
];

describe('nhánh (c) truy xuất và bộ luật dự phòng', () => {
  it('tách từ bỏ dấu, bỏ stopword', () => {
    expect(tokenize('The Carbon-Neutral offsets, Trung hoà')).toEqual(['carbon', 'neutral', 'offset', 'trung', 'hoa']);
  });

  it('BM25 xếp tài liệu khớp lên đầu; RRF gộp hai bảng xếp hạng', () => {
    const idx = buildBm25Index(rules.map((r) => ({ id: r.id, text: `${r.title} ${r.body}` })));
    expect(idx.search('carbon offsetting neutral', 10)[0]!.id).toBe('r1');
    expect(reciprocalRankFusion([['a', 'b'], ['b', 'c']]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });

  it('truy xuất top-k theo từng khu vực, chỉ rule đúng loại claim', () => {
    const c = claim({ type: 'C4_climate', text: 'trung hoà carbon nhờ bù đắp', targetFiber: null, targetQualifier: null });
    const hits = retrieveRules({ rules, claimType: 'C4_climate', query: buildRetrievalQuery(c), jurisdictions: ['EU', 'US'], topK: 1, dense: ['r2', 'r1'] });
    expect(hits.map((h) => h.id)).toEqual(['r1', 'r3']);
    expect(hits[0]!.via).toEqual(['bm25', 'dense']);
    expect(retrieveRules({ rules, claimType: 'C6_collection', query: 'x', jurisdictions: ['EU'], topK: 3 })).toEqual([]);
  });

  it('bộ luật dự phòng chỉ trích rule trong tập truy xuất', () => {
    const c4 = claim({ type: 'C4_climate', text: 'carbon neutral', targetFiber: null, targetQualifier: null });
    expect(heuristicLegalJudgement(c4, ['EU-UCPD-ART6-2d', 'EU-UCPD-ANNEXI-4c'], [])).toMatchObject({
      verdict: 'potentially_misleading',
      ruleCode: 'EU-UCPD-ANNEXI-4c',
    });
    expect(heuristicLegalJudgement(c4, ['EU-UCPD-ART6-2d'], [])).toMatchObject({ verdict: 'insufficient_info', ruleCode: null, reason: 'rule_not_retrieved' });
    expect(heuristicLegalJudgement(c4, [], []).reason).toBe('no_rules');
    const c2 = claim({});
    expect(
      heuristicLegalJudgement(c2, ['US-FTC-260.13(c)', 'EU-UCPD-ANNEXI-4b'], [{ branch: 'attribute', verdict: 'potentially_misleading', reason: 'exceeds_tau' }]),
    ).toMatchObject({ ruleCode: 'EU-UCPD-ANNEXI-4b' });
    expect(heuristicLegalJudgement(claim({ specificity: 0.9 }), ['US-FTC-260.13(a)'], []).reason).toBe('no_basis');
  });
});
