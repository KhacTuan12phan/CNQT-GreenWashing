/**
 * Bộ phát hiện tuyên bố xanh dựa trên luật (heuristic) - chạy không cần LLM, tất định, giải thích được.
 * Dùng khi CLAIM_DETECTOR=heuristic, khi chưa cấu hình ANTHROPIC_API_KEY, hoặc làm phương án dự phòng khi gọi LLM lỗi.
 *
 * Phân loại C1-C6:
 *   C1 generic         "eco-friendly", "sustainable", "kind to the planet", "thân thiện với môi trường"
 *   C2 material        "recycled polyester", "70% organic cotton", "bamboo", "plant-based"
 *   C3 certification   "GOTS certified", "OEKO-TEX", "certified", "chứng nhận"
 *   C4 climate         "carbon neutral", "net zero", "30% less water", "giảm phát thải"
 *   C5 end-of-life     "recyclable", "biodegradable", "compostable", "take-back"
 *   C6 collection      "Conscious collection", "eco line", "bộ sưu tập bền vững"
 *
 * Kết quả là GỢI Ý để thẩm định và người rà soát xem xét, không phải kết luận.
 */
import type { ClaimSource, ClaimType } from './enums';
import { lookupFiber } from './fiber';
import type { ClaimQualifier, DetectedClaim } from './schemas/claim';
import { foldKeepLength, phraseRegExp } from './text';

export interface ClaimDetectionInput {
  title: string;
  description: string;
  bullets: string[];
  badges: string[];
}

export interface SourceField {
  source: ClaimSource;
  sourceIndex: number | null;
  text: string;
}

/** Các trường văn bản marketing được quét (không gồm composition - đó là thông tin khai báo, không phải claim). */
export function sourceFields(input: ClaimDetectionInput): SourceField[] {
  return [
    { source: 'title' as const, sourceIndex: null, text: input.title },
    { source: 'description' as const, sourceIndex: null, text: input.description },
    ...input.bullets.map((text, i) => ({ source: 'bullet' as const, sourceIndex: i, text })),
    ...input.badges.map((text, i) => ({ source: 'badge' as const, sourceIndex: i, text })),
  ].filter((f) => f.text.trim().length > 0);
}

export function sourceText(
  input: ClaimDetectionInput,
  source: ClaimSource,
  sourceIndex: number | null,
): string | null {
  switch (source) {
    case 'title':
      return input.title;
    case 'description':
      return input.description;
    case 'bullet':
      return sourceIndex === null ? null : (input.bullets[sourceIndex] ?? null);
    case 'badge':
      return sourceIndex === null ? null : (input.badges[sourceIndex] ?? null);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Từ điển (đã bỏ dấu, chữ thường; khoảng trắng khớp 1+ khoảng trắng; gạch nối đã thành khoảng trắng)
// ---------------------------------------------------------------------------

const GREEN_ADJ = [
  'conscious',
  'eco',
  'green',
  'sustainable',
  'responsible',
  'planet',
  'earth',
  'ethical',
  'better',
];
const COLLECTION_NOUNS = ['collection', 'line', 'range', 'edit', 'capsule', 'selection'];

const C6 = [
  ...GREEN_ADJ.flatMap((a) => COLLECTION_NOUNS.map((n) => `${a} ${n}`)),
  'join life',
  'conscious choice',
  'committed collection',
  'bo suu tap ben vung',
  'bo suu tap xanh',
  'bo suu tap than thien voi moi truong',
  'dong san pham xanh',
  'dong san pham ben vung',
];

const C3_SCHEMES = [
  'gots',
  'global organic textile standard',
  'oeko tex',
  'oeko tex standard 100',
  'oekotex',
  'standard 100',
  'made in green',
  'grs',
  'global recycled standard',
  'rcs',
  'recycled claim standard',
  'ocs',
  'organic content standard',
  'bluesign',
  'fsc',
  'fair trade',
  'fairtrade',
  'fair trade certified',
  'cradle to cradle',
  'c2c',
  'eu ecolabel',
  'eu flower',
  'nordic swan',
  'better cotton',
  'bci',
  'climate partner',
  'climatepartner',
  'carbon trust',
  'leather working group',
  'lwg',
  'responsible wool standard',
  'rws',
  'responsible down standard',
  'rds',
  'pefc',
  'higg index',
  'b corp',
  'usda organic',
];
const C3_GENERIC = [
  'certified',
  'certification',
  'certificate',
  'eco certified',
  'ecolabel',
  'eco label',
  'green label',
  'chung nhan',
  'duoc chung nhan',
  'nhan sinh thai',
];

const C4 = [
  'carbon neutral',
  'climate neutral',
  'co2 neutral',
  'net zero',
  'carbon negative',
  'climate positive',
  'carbon positive',
  'zero emissions',
  'zero emission',
  'low carbon',
  'lower carbon',
  'carbon footprint',
  'carbon offset',
  'carbon offsets',
  'offset',
  'offsetting',
  'emissions',
  'emission',
  'co2',
  'co 2',
  'greenhouse gas',
  'greenhouse gases',
  'ghg',
  'climate friendly',
  'climate conscious',
  'less water',
  'water saving',
  'saves water',
  'less energy',
  'renewable energy',
  'trung hoa carbon',
  'trung hoa khi hau',
  'phat thai',
  'giam phat thai',
  'khi nha kinh',
  'tiet kiem nuoc',
  'dau chan carbon',
];

const C5 = [
  'recyclable',
  'fully recyclable',
  'biodegradable',
  'compostable',
  'home compostable',
  'circular',
  'circularity',
  'closed loop',
  'take back',
  'return for recycling',
  'recycle me',
  'co the tai che',
  'phan huy sinh hoc',
  'tu phan huy',
  'de phan huy',
];

/** Từ chỉ thuộc tính vật liệu (mở rộng span, suy ra sợi/tỷ lệ). */
const C2_QUALIFIED: {
  pattern: string;
  qualifier: ClaimQualifier | null;
  bamboo?: boolean;
  viOrder?: boolean;
}[] = [
  { pattern: 'recycled', qualifier: 'recycled' },
  { pattern: 'post consumer recycled', qualifier: 'recycled' },
  { pattern: 'pre consumer recycled', qualifier: 'recycled' },
  { pattern: 'organic', qualifier: 'organic' },
  { pattern: 'tai che', qualifier: 'recycled', viOrder: true },
  { pattern: 'huu co', qualifier: 'organic', viOrder: true },
  { pattern: 'bamboo', qualifier: null, bamboo: true },
  { pattern: 'soi tre', qualifier: null, bamboo: true },
  { pattern: 'vai tre', qualifier: null, bamboo: true },
];
const C2_GENERIC = [
  'plant based',
  'natural fibers',
  'natural fibres',
  'natural materials',
  'bio based',
  'biobased',
  'vegan leather',
  'upcycled',
  'deadstock',
  'regenerative',
  'repreve',
  'econyl',
  'rpet',
  'soi tu nhien',
  'nguyen lieu tu nhien',
];

const C1 = [
  'eco friendly',
  'eco',
  'environmentally friendly',
  'environment friendly',
  'earth friendly',
  'planet friendly',
  'kind to the planet',
  'good for the planet',
  'better for the planet',
  'better for the environment',
  'save the planet',
  'saving the planet',
  'saves the planet',
  'sustainable',
  'sustainably',
  'sustainably made',
  'sustainability',
  'green choice',
  'green option',
  'green alternative',
  'go green',
  'green fashion',
  'greener',
  'conscious',
  'consciously',
  'eco conscious',
  'eco responsible',
  'responsibly made',
  'responsible',
  'ethical',
  'ethically made',
  'guilt free',
  'low impact',
  'lower impact',
  'reduced impact',
  'minimal impact',
  'reduce waste',
  'reduces waste',
  'zero waste',
  'than thien voi moi truong',
  'than thien moi truong',
  'ben vung',
  'song xanh',
  'thoi trang xanh',
  'lua chon xanh',
  'tieu dung xanh',
  'vi moi truong',
  'bao ve moi truong',
  'vi hanh tinh',
];

interface Candidate {
  type: ClaimType;
  start: number;
  end: number;
  priority: number;
  specificity: number;
  confidence: number;
  cues: string[];
  targetFiber: string | null;
  targetQualifier: ClaimQualifier | null;
  claimedSharePct: number | null;
  shareImplied: boolean;
}

const RE = {
  c6: phraseRegExp(C6, 'g'),
  c3Scheme: phraseRegExp(C3_SCHEMES, 'g'),
  c3Generic: phraseRegExp(C3_GENERIC, 'g'),
  c4: phraseRegExp(C4, 'g'),
  c5: phraseRegExp(C5, 'g'),
  c2q: phraseRegExp(
    C2_QUALIFIED.map((x) => x.pattern),
    'g',
  ),
  c2g: phraseRegExp(C2_GENERIC, 'g'),
  c1: phraseRegExp(C1, 'g'),
};

const PARTIAL_WORDS = new Set([
  'with',
  'contains',
  'containing',
  'including',
  'includes',
  'include',
  'some',
  'part',
  'partly',
  'partially',
  'portion',
  'blend',
  'blended',
  'mix',
  'features',
  'featuring',
  'using',
  'uses',
  'use',
  'chua',
  'pha',
  'phan',
]);

const SHARE_BEFORE = /(\d{1,3}(?:[.,]\d+)?)\s*%\s*$/;
const SHARE_AFTER = /^\s*(\d{1,3}(?:[.,]\d+)?)\s*%/;
const LICENSE_AFTER =
  /^[^.!?\n]{0,30}?(?<![a-z])(?:license|licence|lic|no|number|cert|so|ma)\s*[.:#]?\s*(?:[a-z]{1,4}[\s-]?)?\d[\d-]{3,}/;

function toNumber(s: string): number {
  return Number(s.replace(',', '.'));
}

/** Đoạn câu ngay trước vị trí (cắt tại dấu kết câu gần nhất). */
function sentenceBefore(folded: string, pos: number, max = 60): string {
  const w = folded.slice(Math.max(0, pos - max), pos);
  const cut = Math.max(w.lastIndexOf('.'), w.lastIndexOf('!'), w.lastIndexOf('?'), w.lastIndexOf('\n'));
  return cut >= 0 ? w.slice(cut + 1) : w;
}

function sentenceAround(folded: string, start: number, end: number): string {
  return (
    sentenceBefore(folded, start, 80) +
    folded.slice(start, end) +
    folded.slice(end, end + 80).split(/[.!?\n]/)[0]
  );
}

/** Thử khớp tên sợi ở 1-2 từ ngay sau vị trí. */
function fiberAfter(folded: string, end: number): { fiber: string; end: number } | null {
  const m = /^(\s+)([a-z0-9]+)(?:(\s+)([a-z0-9]+))?/.exec(folded.slice(end));
  if (!m) return null;
  const w1 = m[2]!;
  if (m[4]) {
    const two = lookupFiber(`${w1} ${m[4]}`, { prose: true });
    if (two) return { fiber: two, end: end + m[0].length };
  }
  const one = lookupFiber(w1, { prose: true });
  return one ? { fiber: one, end: end + m[1]!.length + w1.length } : null;
}

/** Thử khớp tên sợi ở 1-2 từ ngay trước vị trí (trật tự tiếng Việt: "polyester tái chế", "sợi bông hữu cơ"). */
function fiberBefore(folded: string, start: number): { fiber: string; start: number } | null {
  const m = /(?:([a-z0-9]+)(\s+))?([a-z0-9]+)(\s+)$/.exec(folded.slice(Math.max(0, start - 40), start));
  if (!m) return null;
  const base = Math.max(0, start - 40) + (m.index ?? 0);
  if (m[1]) {
    const two = lookupFiber(`${m[1]} ${m[3]}`, { prose: true });
    if (two) return { fiber: two, start: base };
  }
  const one = lookupFiber(m[3]!, { prose: true });
  return one ? { fiber: one, start: base + (m[1] ? m[1].length + m[2]!.length : 0) } : null;
}

function base(type: ClaimType, start: number, end: number, cue: string, p: Partial<Candidate>): Candidate {
  return {
    type,
    start,
    end,
    priority: 0,
    specificity: 0.1,
    confidence: 0.6,
    cues: [cue],
    targetFiber: null,
    targetQualifier: null,
    claimedSharePct: null,
    shareImplied: false,
    ...p,
  };
}

function collect(folded: string): Candidate[] {
  const out: Candidate[] = [];
  const each = (re: RegExp, fn: (cue: string, start: number, end: number) => void) => {
    re.lastIndex = 0;
    for (const m of folded.matchAll(re)) {
      const cue = m[1]!;
      const start = (m.index ?? 0) + m[0].indexOf(cue);
      fn(cue, start, start + cue.length);
    }
  };

  each(RE.c6, (cue, s, e) =>
    out.push(base('C6_collection', s, e, cue, { priority: 5, specificity: 0.2, confidence: 0.75 })),
  );

  each(RE.c3Scheme, (cue, s, e) => {
    // "GOTS certified", "OEKO-TEX® Standard 100 certified" → một claim
    const suffix = /^\s*(?:®|™)?\s*(?:certified|certification|certificate|label|chung nhan)(?![a-z0-9])/.exec(
      folded.slice(e),
    );
    const e2 = suffix ? e + suffix[0].length : e;
    const lic = LICENSE_AFTER.exec(folded.slice(e2));
    const end = lic ? e2 + lic[0].length : e2;
    out.push(
      base('C3_certification', s, end, cue, {
        priority: 6,
        specificity: lic ? 0.85 : 0.6,
        confidence: 0.85,
      }),
    );
  });
  each(RE.c3Generic, (cue, s, e) =>
    out.push(base('C3_certification', s, e, cue, { priority: 4, specificity: 0.3, confidence: 0.6 })),
  );

  each(RE.c4, (cue, s, e) => {
    const quantified = /\d/.test(sentenceAround(folded, s, e));
    out.push(
      base('C4_climate', s, e, cue, {
        priority: 4,
        specificity: quantified ? 0.6 : 0.3,
        confidence: cue === 'offset' || cue === 'emission' ? 0.55 : 0.75,
      }),
    );
  });

  each(RE.c5, (cue, s, e) => {
    const share = SHARE_BEFORE.exec(folded.slice(Math.max(0, s - 12), s));
    const start = share ? s - share[0].length : s;
    out.push(
      base('C5_end_of_life', start, e, cue, {
        priority: 3,
        specificity: share ? 0.6 : 0.35,
        confidence: 0.75,
      }),
    );
  });

  each(RE.c2q, (cue, s, e) => {
    const def = C2_QUALIFIED.find((x) => x.pattern === cue.replace(/\s+/g, ' '))!;
    let start = s;
    let end = e;
    let fiber: string | null = def.bamboo ? 'bamboo' : null;
    if (!def.bamboo) {
      const f = def.viOrder ? fiberBefore(folded, s) : fiberAfter(folded, e);
      if (f) {
        fiber = f.fiber;
        if ('start' in f) start = f.start;
        else end = f.end;
      }
    }
    let share: number | null = null;
    const before = SHARE_BEFORE.exec(folded.slice(Math.max(0, start - 12), start));
    if (before) {
      share = toNumber(before[1]!);
      start -= before[0].length;
    } else {
      const after = SHARE_AFTER.exec(folded.slice(end));
      if (after) {
        share = toNumber(after[1]!);
        end += after[0].length;
      }
    }
    if (share !== null && (share < 0 || share > 100)) share = null;

    let implied = false;
    if (share === null) {
      const words = sentenceBefore(folded, start).trim().split(/\s+/).slice(-3);
      const partial = words.some((w) => PARTIAL_WORDS.has(w));
      if (!partial) {
        share = 100;
        implied = true;
      }
    }
    out.push(
      base('C2_material', start, end, cue, {
        priority: 5,
        specificity: Math.min(1, (fiber ? 0.55 : 0.4) + (share !== null && !implied ? 0.3 : 0)),
        confidence: share !== null && !implied ? 0.9 : 0.75,
        targetFiber: fiber,
        targetQualifier: def.qualifier,
        claimedSharePct: share,
        shareImplied: implied,
      }),
    );
  });
  each(RE.c2g, (cue, s, e) =>
    out.push(base('C2_material', s, e, cue, { priority: 3, specificity: 0.25, confidence: 0.65 })),
  );

  each(RE.c1, (cue, s, e) => {
    const ambiguous = ['conscious', 'responsible', 'ethical', 'eco', 'greener'].includes(cue);
    out.push(
      base('C1_generic', s, e, cue, { priority: 1, specificity: 0.1, confidence: ambiguous ? 0.55 : 0.75 }),
    );
  });

  return out;
}

/** Loại ứng viên lồng trong ứng viên dài hơn/ưu tiên hơn; gộp ứng viên cùng loại sát nhau trong một câu. */
function resolve(cands: Candidate[], folded: string): Candidate[] {
  const sorted = [...cands].sort((a, b) => b.end - b.start - (a.end - a.start) || b.priority - a.priority);
  const kept: Candidate[] = [];
  for (const c of sorted) {
    if (kept.some((k) => c.start < k.end && k.start < c.end)) continue;
    kept.push(c);
  }
  kept.sort((a, b) => a.start - b.start);

  const merged: Candidate[] = [];
  for (const c of kept) {
    const prev = merged[merged.length - 1];
    const gap = prev ? folded.slice(prev.end, c.start) : '';
    if (
      prev &&
      prev.type === c.type &&
      c.type !== 'C2_material' &&
      c.type !== 'C3_certification' &&
      gap.length <= 14 &&
      !/[.,!?\n;:]/.test(gap)
    ) {
      prev.end = c.end;
      prev.cues.push(...c.cues);
      prev.specificity = Math.max(prev.specificity, c.specificity);
      prev.confidence = Math.max(prev.confidence, c.confidence);
      continue;
    }
    merged.push({ ...c, cues: [...c.cues] });
  }
  return merged;
}

export const HEURISTIC_DETECTOR_VERSION = 'heuristic-2026.12.1';
const MAX_CLAIMS = 60;

export function detectClaimsHeuristic(input: ClaimDetectionInput): DetectedClaim[] {
  const claims: DetectedClaim[] = [];
  for (const field of sourceFields(input)) {
    const folded = foldKeepLength(field.text);
    const seen = new Set<string>();
    for (const c of resolve(collect(folded), folded)) {
      const text = field.text.slice(c.start, c.end);
      const key = `${c.type}|${folded.slice(c.start, c.end).replace(/\s+/g, ' ')}`;
      if (seen.has(key)) continue; // cùng một cụm lặp lại trong cùng trường
      seen.add(key);
      claims.push({
        type: c.type,
        source: field.source,
        sourceIndex: field.sourceIndex,
        text,
        spanStart: c.start,
        spanEnd: c.end,
        specificity: round2(c.specificity),
        targetFiber: c.targetFiber,
        targetQualifier: c.targetQualifier,
        claimedSharePct: c.claimedSharePct,
        shareImplied: c.shareImplied,
        cues: [...new Set(c.cues.map((x) => x.replace(/\s+/g, ' ')))],
        confidence: round2(c.confidence),
        rationale: null,
        detector: 'heuristic',
      });
      if (claims.length >= MAX_CLAIMS) return claims;
    }
  }
  return claims;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
