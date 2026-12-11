import type { Claim, ListingDetail } from '@cnqt/shared';
import { describe, expect, it } from 'vitest';
import {
  assessClaim,
  brandName,
  buildInsights,
  distribution,
  initials,
  isAbsoluteClaim,
  matchesQuery,
  sentenceSnippet,
} from './claim-insights';

const claim = (over: Partial<Claim>): Claim => ({
  id: '00000000-0000-4000-8000-000000000001',
  language: 'vi',
  type: 'C1_generic',
  source: 'description',
  sourceIndex: null,
  text: '',
  spanStart: 0,
  spanEnd: 0,
  specificity: 0.1,
  targetFiber: null,
  targetQualifier: null,
  claimedSharePct: null,
  shareImplied: false,
  cues: [],
  confidence: 0.8,
  rationale: null,
  detector: 'heuristic',
  finalVerdict: null,
  needsReview: false,
  ...over,
});

describe('sentenceSnippet', () => {
  const text = 'Áo mềm, thoáng. Chất liệu 100% thân thiện môi trường, an toàn cho hành tinh. Giặt máy 30°C.';
  const start = text.indexOf('100%');
  const end = start + '100% thân thiện môi trường'.length;

  it('cắt đúng câu chứa cụm và giữ dấu kết câu', () => {
    expect(sentenceSnippet(text, start, end, 'x')).toEqual({
      before: 'Chất liệu ',
      mark: '100% thân thiện môi trường',
      after: ', an toàn cho hành tinh.',
    });
  });

  it('dùng văn bản claim khi span không hợp lệ', () => {
    expect(sentenceSnippet(text, 10, 999, 'eco')).toEqual({ before: '', mark: 'eco', after: '' });
    expect(sentenceSnippet(null, 0, 3, 'eco').mark).toBe('eco');
  });

  it('rút gọn câu quá dài quanh cụm', () => {
    const long = 'a '.repeat(200) + 'eco-friendly' + ' b'.repeat(200) + '.';
    const s = long.indexOf('eco');
    const snip = sentenceSnippet(long, s, s + 12, 'x', 60);
    expect(snip.mark).toBe('eco-friendly');
    expect(snip.before.startsWith('…')).toBe(true);
    expect(snip.after.endsWith('…')).toBe(true);
    expect(snip.before.length + snip.after.length).toBeLessThanOrEqual(60);
  });
});

describe('assessClaim / isAbsoluteClaim', () => {
  it('ưu tiên kết luận thẩm định', () => {
    expect(assessClaim({ finalVerdict: 'substantiated', specificity: 0 })).toEqual({
      assessment: 'substantiated',
      verified: true,
    });
    expect(assessClaim({ finalVerdict: 'potentially_misleading', specificity: 1 }).assessment).toBe(
      'greenwash',
    );
  });

  it('đánh giá sơ bộ theo độ cụ thể', () => {
    expect(assessClaim({ finalVerdict: null, specificity: 0.1 })).toEqual({
      assessment: 'greenwash',
      verified: false,
    });
    expect(assessClaim({ finalVerdict: null, specificity: 0.4 }).assessment).toBe('no_evidence');
    expect(assessClaim({ finalVerdict: null, specificity: 0.85 }).assessment).toBe('specific');
  });

  it('nhận ra tuyệt đối hoá, bỏ qua tỷ lệ sợi cụ thể', () => {
    expect(isAbsoluteClaim({ text: '100% thân thiện môi trường', cues: [], specificity: 0.1 })).toBe(true);
    expect(isAbsoluteClaim({ text: 'kind to the planet', cues: [], specificity: 0.1 })).toBe(true);
    expect(isAbsoluteClaim({ text: '100% organic cotton', cues: [], specificity: 0.85 })).toBe(false);
    expect(isAbsoluteClaim({ text: 'eco-friendly', cues: ['eco friendly'], specificity: 0.1 })).toBe(false);
  });
});

describe('buildInsights', () => {
  const listing = (id: string, claims: Claim[], certs = 0): ListingDetail =>
    ({
      id,
      title: 'T',
      description: 'Eco-friendly tee. 100% organic cotton.',
      bullets: [],
      badges: [],
      composition: '',
      claims,
      certifications: Array.from({ length: certs }, () => ({
        id,
        rawLabel: 'GOTS',
        licenseNo: null,
        claimId: null,
      })),
    }) as unknown as ListingDetail;

  it('xếp tuyên bố mơ hồ, không chứng nhận lên đầu', () => {
    const vague = claim({ id: 'a', text: 'Eco-friendly', spanStart: 0, spanEnd: 12, specificity: 0.1 });
    const specific = claim({
      id: 'b',
      type: 'C2_material',
      text: '100% organic cotton',
      spanStart: 18,
      spanEnd: 37,
      specificity: 0.85,
    });
    const res = buildInsights([listing('L1', [specific]), listing('L2', [vague])]);
    expect(res.map((r) => r.claim.id)).toEqual(['a', 'b']);
    expect(res[0]!.snippet).toEqual({ before: '', mark: 'Eco-friendly', after: ' tee.' });
    expect(distribution(res)).toEqual([
      { assessment: 'greenwash', verified: false, count: 1 },
      { assessment: 'specific', verified: false, count: 1 },
    ]);
  });
});

describe('tiện ích hiển thị', () => {
  it('tên thương hiệu và chữ viết tắt', () => {
    expect(brandName('Demo Brand (Lumi Threads)')).toBe('Lumi Threads');
    expect(brandName('Nova Basics')).toBe('Nova Basics');
    expect(initials('Lumi Threads')).toBe('LT');
    expect(initials('đồ xanh')).toBe('ĐX');
  });

  it('tìm kiếm không dấu', () => {
    expect(matchesQuery('than thien', 'Chất liệu thân thiện')).toBe(true);
    expect(matchesQuery('', null)).toBe(true);
    expect(matchesQuery('xyz', 'abc', null)).toBe(false);
  });
});
