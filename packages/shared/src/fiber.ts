/**
 * Bộ phân tích thành phần sợi (fiber composition parser).
 *
 * Đầu vào: chuỗi thành phần như trên nhãn, vd
 *   "65% recycled polyester, 35% cotton"
 *   "Shell: 100% nylon; Lining: 95% viscose (bamboo), 5% elastane"
 *   "Cotton 95% / Elastane 5%"   "95% bông, 5% spandex"
 * Đầu ra: danh sách cặp (sợi chuẩn hoá, %) kèm cờ recycled/organic, họ sợi và cảnh báo.
 *
 * Quy ước về tre (bamboo): theo FTC 16 CFR 303.7 và hướng dẫn liên quan, sợi "bamboo" trên thị trường
 * gần như luôn là viscose/rayon tái sinh từ cellulose tre. Vì vậy:
 *   - "bamboo" đứng một mình  → fiber = viscose, bambooMarketing = true, cảnh báo bamboo_unqualified
 *   - "viscose (bamboo)", "rayon from bamboo" → viscose, bambooMarketing = true
 *   - "bamboo lyocell" / "bamboo modal" → lyocell / modal, bambooMarketing = true
 *   - "mechanically processed bamboo" / "bamboo linen" → bamboo (sợi tự nhiên), bambooMarketing = false
 *
 * Hàm thuần, không I/O - dùng chung cho API, worker và test.
 */
import type { FiberFamily } from './enums';
import { escapeRegExp as escapeRe, foldKeepLength, foldText, phraseRegExp as wordRe } from './text';

export type FiberPart = 'shell' | 'lining' | 'filling' | 'trim';

export interface FiberComponent {
  /** Thứ tự xuất hiện (0-based) trên toàn chuỗi. */
  ord: number;
  /** Phần sản phẩm nếu nhãn chia phần (vỏ/lót/…); null khi không chia. */
  part: FiberPart | null;
  /** Đoạn văn bản gốc của thành phần này. */
  rawToken: string;
  /** Tên sợi chuẩn hoá (tiếng Anh, chữ thường), vd "polyester", "viscose". */
  fiber: string;
  family: FiberFamily;
  isRecycled: boolean;
  isOrganic: boolean;
  /** Tỷ lệ % khai báo; null nếu nhãn không ghi. */
  sharePct: number | null;
  /** Sản phẩm dùng chữ "bamboo"/"tre" để quảng bá sợi tái sinh từ tre. */
  bambooMarketing: boolean;
}

export type FiberWarning =
  | { code: 'empty' }
  | { code: 'sum_not_100'; part: FiberPart | null; total: number }
  | { code: 'missing_share'; token: string }
  | { code: 'unknown_fiber'; token: string }
  | { code: 'bamboo_unqualified'; token: string }
  | { code: 'share_out_of_range'; token: string };

export interface FiberParseResult {
  components: FiberComponent[];
  /** Tổng % theo từng phần (chỉ tính các thành phần có %). */
  totals: { part: FiberPart | null; total: number }[];
  warnings: FiberWarning[];
}

// ---------------------------------------------------------------------------
// Từ điển
// ---------------------------------------------------------------------------

interface FiberDef {
  fiber: string;
  family: FiberFamily;
  /** Mẫu đã bỏ dấu, chữ thường. */
  patterns: string[];
  /** Từ khoá ngầm định recycled (vd thương hiệu sợi tái chế). */
  impliesRecycled?: string[];
}

const FIBERS: FiberDef[] = [
  // Tự nhiên (thực vật)
  {
    fiber: 'cotton',
    family: 'natural',
    patterns: ['cotton', 'coton', 'baumwolle', 'algodon', 'cotone', 'bong', 'soi bong', 'co'],
  },
  {
    fiber: 'linen',
    family: 'natural',
    patterns: ['linen', 'flax', 'lin', 'leinen', 'lino', 'lanh', 'vai lanh'],
  },
  { fiber: 'hemp', family: 'natural', patterns: ['hemp', 'chanvre', 'hanf', 'canapa', 'gai dau'] },
  { fiber: 'jute', family: 'natural', patterns: ['jute', 'day'] },
  { fiber: 'ramie', family: 'natural', patterns: ['ramie', 'gai'] },
  // Động vật
  {
    fiber: 'wool',
    family: 'animal',
    patterns: ['wool', 'merino', 'merino wool', 'laine', 'wolle', 'lana', 'len', 'virgin wool', 'lambswool'],
  },
  { fiber: 'cashmere', family: 'animal', patterns: ['cashmere', 'cachemire', 'kaschmir'] },
  { fiber: 'alpaca', family: 'animal', patterns: ['alpaca'] },
  { fiber: 'mohair', family: 'animal', patterns: ['mohair'] },
  { fiber: 'angora', family: 'animal', patterns: ['angora'] },
  { fiber: 'silk', family: 'animal', patterns: ['silk', 'soie', 'seide', 'seta', 'lua', 'to tam'] },
  {
    fiber: 'down',
    family: 'animal',
    patterns: ['down', 'duck down', 'goose down', 'long vit', 'long ngong'],
  },
  { fiber: 'feather', family: 'animal', patterns: ['feather', 'feathers', 'long vu'] },
  { fiber: 'leather', family: 'animal', patterns: ['leather', 'cuir', 'leder', 'da that'] },
  // Tái sinh cellulose
  {
    fiber: 'viscose',
    family: 'regenerated_cellulosic',
    patterns: ['viscose', 'rayon', 'viscose rayon', 'viskose', 'viscosa'],
  },
  { fiber: 'modal', family: 'regenerated_cellulosic', patterns: ['modal', 'tencel modal', 'lenzing modal'] },
  {
    fiber: 'lyocell',
    family: 'regenerated_cellulosic',
    patterns: ['lyocell', 'tencel', 'tencel lyocell', 'lenzing lyocell'],
  },
  { fiber: 'cupro', family: 'regenerated_cellulosic', patterns: ['cupro', 'cuprammonium', 'bemberg'] },
  { fiber: 'acetate', family: 'regenerated_cellulosic', patterns: ['acetate', 'triacetate', 'acetat'] },
  // Tổng hợp
  {
    fiber: 'polyester',
    family: 'synthetic',
    patterns: ['polyester', 'polyesters', 'poly', 'pes', 'pet', 'rpet', 'repreve', 'polyeste'],
    impliesRecycled: ['rpet', 'repreve'],
  },
  {
    fiber: 'polyamide',
    family: 'synthetic',
    patterns: ['polyamide', 'nylon', 'pa', 'econyl', 'ni long', 'nilon', 'polyamid'],
    impliesRecycled: ['econyl'],
  },
  {
    fiber: 'elastane',
    family: 'synthetic',
    patterns: ['elastane', 'spandex', 'lycra', 'elasthan', 'elastan', 'ea', 'el', 'soi dan hoi'],
  },
  { fiber: 'acrylic', family: 'synthetic', patterns: ['acrylic', 'acrylique', 'acryl', 'pan'] },
  { fiber: 'modacrylic', family: 'synthetic', patterns: ['modacrylic'] },
  { fiber: 'polypropylene', family: 'synthetic', patterns: ['polypropylene', 'pp'] },
  { fiber: 'polyurethane', family: 'synthetic', patterns: ['polyurethane', 'pu'] },
  { fiber: 'polyethylene', family: 'synthetic', patterns: ['polyethylene', 'pe'] },
  { fiber: 'metallic', family: 'other', patterns: ['metallic', 'metal', 'lurex'] },
];

const RECYCLED_PATTERNS = [
  'recycled',
  'recycle',
  'recyclee',
  'recycelt',
  'riciclato',
  'reciclado',
  'tai che',
  'post consumer',
  'pre consumer',
];
const ORGANIC_PATTERNS = ['organic', 'organique', 'biologique', 'biologico', 'huu co', 'oko', 'oeko organic'];
const BAMBOO_PATTERNS = ['bamboo', 'bambou', 'bambus', 'tre', 'soi tre'];
const BAMBOO_MECHANICAL = ['mechanically processed', 'mechanical', 'bamboo linen', 'bast'];

const PART_LABELS: { part: FiberPart; patterns: string[] }[] = [
  {
    part: 'shell',
    patterns: [
      'shell',
      'outer',
      'outer fabric',
      'main fabric',
      'main',
      'body',
      'face',
      'vo',
      'than',
      'lop ngoai',
      'vai chinh',
    ],
  },
  { part: 'lining', patterns: ['lining', 'lining fabric', 'lop lot', 'lot', 'doublure', 'futter'] },
  {
    part: 'filling',
    patterns: ['filling', 'fill', 'padding', 'wadding', 'insulation', 'ruot', 'bong lot', 'lop dem'],
  },
  { part: 'trim', patterns: ['trim', 'rib', 'ribbing', 'contrast', 'pocket', 'pocketing', 'vien', 'bo'] },
];

// ---------------------------------------------------------------------------
// Tiện ích chuỗi
// ---------------------------------------------------------------------------

const RECYCLED_RE = wordRe(RECYCLED_PATTERNS);
const ORGANIC_RE = wordRe(ORGANIC_PATTERNS);
const BAMBOO_RE = wordRe(BAMBOO_PATTERNS);
const BAMBOO_MECH_RE = wordRe(BAMBOO_MECHANICAL);
const ALL_RE = /(?:^|[^a-z0-9])(all|pure|toan bo|nguyen chat)(?=$|[^a-z0-9])/;

const FIBER_INDEX: { def: FiberDef; pattern: string; re: RegExp }[] = FIBERS.flatMap((def) =>
  def.patterns.map((pattern) => ({ def, pattern, re: wordRe([pattern]) })),
).sort((a, b) => b.pattern.length - a.pattern.length);

function findFiber(folded: string): { def: FiberDef; pattern: string } | null {
  for (const entry of FIBER_INDEX) {
    if (entry.re.test(folded)) return { def: entry.def, pattern: entry.pattern };
  }
  return null;
}

/** Mã/từ ngắn dễ trùng với từ thường khi dò trong văn bản marketing (không phải nhãn thành phần). */
const AMBIGUOUS_IN_PROSE = new Set([
  'co',
  'pa',
  'pe',
  'pp',
  'pu',
  'ea',
  'el',
  'pan',
  'day',
  'gai',
  'lin',
  'poly',
  'down',
  'metal',
]);

/**
 * Tra tên sợi chuẩn từ một cụm từ đã fold (1-3 từ). Trả null nếu không phải tên sợi.
 * prose = true: bỏ qua các mã ngắn dễ nhầm (dùng khi dò trong mô tả sản phẩm).
 */
export function lookupFiber(folded: string, opts: { prose?: boolean } = {}): string | null {
  const f = folded.trim();
  if (opts.prose && AMBIGUOUS_IN_PROSE.has(f)) return null;
  if (BAMBOO_PATTERNS.includes(f)) return 'bamboo';
  for (const def of FIBERS) if (def.patterns.includes(f)) return def.fiber;
  return null;
}

function defOf(fiber: string): FiberDef {
  const d = FIBERS.find((f) => f.fiber === fiber);
  if (!d) throw new Error(`unknown fiber def ${fiber}`);
  return d;
}

// ---------------------------------------------------------------------------
// Tách phần (vỏ / lót / …)
// ---------------------------------------------------------------------------

interface Segment {
  part: FiberPart | null;
  text: string;
}

const PART_LABEL_RE = new RegExp(
  `(?:^|[\\n;,.|]|\\s)\\s*(${PART_LABELS.flatMap((p) => p.patterns)
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join('|')})\\s*(?:fabric|material)?\\s*[:：]`,
  'g',
);

function partOf(label: string): FiberPart | null {
  const f = foldText(label);
  for (const p of PART_LABELS) if (p.patterns.includes(f)) return p.part;
  return null;
}

function splitParts(raw: string): Segment[] {
  const folded = foldKeepLength(raw);
  const marks: { part: FiberPart | null; labelStart: number; contentStart: number }[] = [];
  for (const m of folded.matchAll(PART_LABEL_RE)) {
    const label = m[1]!;
    const labelStart = (m.index ?? 0) + m[0].indexOf(label);
    marks.push({ part: partOf(label), labelStart, contentStart: (m.index ?? 0) + m[0].length });
  }
  if (marks.length === 0) return [{ part: null, text: raw }];

  const segments: Segment[] = [];
  const head = raw.slice(0, marks[0]!.labelStart).trim();
  if (/\d\s*%/.test(head)) segments.push({ part: null, text: head });
  marks.forEach((mk, i) => {
    const end = i + 1 < marks.length ? marks[i + 1]!.labelStart : raw.length;
    segments.push({ part: mk.part, text: raw.slice(mk.contentStart, end) });
  });
  return segments;
}

// ---------------------------------------------------------------------------
// Tách thành phần trong một phần
// ---------------------------------------------------------------------------

const SHARE_RE = /(\d{1,3}(?:\.\d+)?)\s*%/;

const SEPARATOR_RE = /[,;+\n|]|\s*\/\s*(?=\d)|(?<=%)\s*\/|\s(?:and|&|va|và|und|et|y)\s/i;

function tokenize(segment: string): string[] {
  // dấu phẩy thập phân: "97,5%" → "97.5%"
  const s = segment.replace(/(\d),(\d+\s*%)/g, '$1.$2');
  const out: string[] = [];
  for (const piece of s.split(SEPARATOR_RE)) {
    const p = (piece ?? '').trim();
    if (!p) continue;
    const matches = [...p.matchAll(/\d{1,3}(?:\.\d+)?\s*%/g)];
    if (matches.length <= 1) {
      out.push(p);
      continue;
    }
    // Nhiều "NN%" không có dấu phân cách: "95% cotton 5% elastane" hoặc "Cotton 95% Elastane 5%"
    const shareFirst = /^\d/.test(p);
    const cuts = shareFirst
      ? matches.slice(1).map((m) => m.index ?? 0)
      : matches.slice(0, -1).map((m) => (m.index ?? 0) + m[0].length);
    let start = 0;
    for (const cut of cuts) {
      out.push(p.slice(start, cut));
      start = cut;
    }
    out.push(p.slice(start));
  }
  return out.map((t) => t.trim().replace(/^[\s.:-]+|[\s.:-]+$/g, '')).filter((t) => t.length > 0);
}

interface Parsed {
  fiber: string;
  family: FiberFamily;
  isRecycled: boolean;
  isOrganic: boolean;
  bambooMarketing: boolean;
  unknown: boolean;
  bambooUnqualified: boolean;
}

function classifyToken(text: string): Parsed {
  const folded = foldText(text.replace(SHARE_RE, ' '));
  const isRecycledWord = RECYCLED_RE.test(folded);
  const isOrganic = ORGANIC_RE.test(folded);

  if (BAMBOO_RE.test(folded)) {
    const hit = findFiber(folded);
    if (BAMBOO_MECH_RE.test(folded)) {
      return {
        fiber: 'bamboo',
        family: 'natural',
        isRecycled: isRecycledWord,
        isOrganic,
        bambooMarketing: false,
        unknown: false,
        bambooUnqualified: false,
      };
    }
    const regen = hit && hit.def.family === 'regenerated_cellulosic' ? hit.def : null;
    const def = regen ?? defOf('viscose');
    return {
      fiber: def.fiber,
      family: def.family,
      isRecycled: isRecycledWord,
      isOrganic,
      bambooMarketing: true,
      unknown: false,
      bambooUnqualified: !regen,
    };
  }

  const hit = findFiber(folded);
  if (!hit) {
    const cleaned = folded.replace(RECYCLED_RE, ' ').replace(ORGANIC_RE, ' ').replace(/\s+/g, ' ').trim();
    return {
      fiber: cleaned || 'unknown',
      family: 'other',
      isRecycled: isRecycledWord,
      isOrganic,
      bambooMarketing: false,
      unknown: true,
      bambooUnqualified: false,
    };
  }
  return {
    fiber: hit.def.fiber,
    family: hit.def.family,
    isRecycled: isRecycledWord || (hit.def.impliesRecycled?.includes(hit.pattern) ?? false),
    isOrganic,
    bambooMarketing: false,
    unknown: false,
    bambooUnqualified: false,
  };
}

/** Sai số làm tròn chấp nhận khi kiểm tổng 100%. */
export const FIBER_SUM_TOLERANCE = 0.5;

export function parseFiberComposition(raw: string | null | undefined): FiberParseResult {
  const input = (raw ?? '').trim();
  if (!input) return { components: [], totals: [], warnings: [{ code: 'empty' }] };

  const components: FiberComponent[] = [];
  const warnings: FiberWarning[] = [];
  let ord = 0;

  for (const seg of splitParts(input)) {
    for (const token of tokenize(seg.text)) {
      const folded = foldText(token);
      // bỏ các mảnh không chứa chữ cái (vd "100%")? - vẫn giữ nếu có %: sẽ thành unknown
      if (!/[a-z]/.test(folded)) {
        if (SHARE_RE.test(token)) warnings.push({ code: 'unknown_fiber', token });
        continue;
      }
      const shareMatch = SHARE_RE.exec(token);
      let sharePct: number | null = shareMatch ? Number(shareMatch[1]) : null;
      if (sharePct === null && ALL_RE.test(folded)) sharePct = 100;
      if (sharePct !== null && (sharePct <= 0 || sharePct > 100)) {
        warnings.push({ code: 'share_out_of_range', token });
        sharePct = null;
      }

      const p = classifyToken(token);
      if (p.unknown) warnings.push({ code: 'unknown_fiber', token });
      if (p.bambooUnqualified) warnings.push({ code: 'bamboo_unqualified', token });
      if (sharePct === null) warnings.push({ code: 'missing_share', token });

      components.push({
        ord: ord++,
        part: seg.part,
        rawToken: token,
        fiber: p.fiber,
        family: p.family,
        isRecycled: p.isRecycled,
        isOrganic: p.isOrganic,
        sharePct,
        bambooMarketing: p.bambooMarketing,
      });
    }
  }

  // Một thành phần duy nhất không ghi % trong một phần → coi như 100% ("Polyester")? Không suy diễn:
  // nhãn thiếu % là thông tin cần người rà soát; chỉ cảnh báo.

  const totals: { part: FiberPart | null; total: number }[] = [];
  const byPart = new Map<FiberPart | null, FiberComponent[]>();
  for (const c of components) {
    const list = byPart.get(c.part) ?? [];
    list.push(c);
    byPart.set(c.part, list);
  }
  for (const [part, list] of byPart) {
    const withShare = list.filter((c) => c.sharePct !== null);
    const total = round2(withShare.reduce((s, c) => s + (c.sharePct ?? 0), 0));
    totals.push({ part, total });
    if (withShare.length > 0 && Math.abs(total - 100) > FIBER_SUM_TOLERANCE) {
      warnings.push({ code: 'sum_not_100', part, total });
    }
  }
  if (components.length === 0) warnings.push({ code: 'empty' });

  return { components, totals, warnings };
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/**
 * Phần "chính" để so khớp với claim: shell nếu có, nếu không là phần không nhãn, nếu không là phần đầu tiên.
 */
export function mainPart(components: FiberComponent[]): FiberPart | null {
  if (components.some((c) => c.part === 'shell')) return 'shell';
  if (components.some((c) => c.part === null)) return null;
  return components[0]?.part ?? null;
}

export interface StatedShareQuery {
  /** Sợi đích (chuẩn hoá) - null nghĩa là mọi sợi. */
  fiber?: string | null;
  /** Thuộc tính đích: recycled / organic - null nghĩa là không lọc. */
  qualifier?: 'recycled' | 'organic' | null;
}

/**
 * s_stated: tổng % trên phần chính của các thành phần khớp (sợi, thuộc tính).
 * Trả null khi không có thành phần nào ghi % ở phần chính (không thể so sánh).
 */
export function statedShare(components: FiberComponent[], q: StatedShareQuery): number | null {
  const part = mainPart(components);
  const inPart = components.filter((c) => c.part === part);
  if (!inPart.some((c) => c.sharePct !== null)) return null;
  const fiber = q.fiber ? normalizeFiberName(q.fiber) : null;
  const matched = inPart.filter(
    (c) =>
      (fiber === null || c.fiber === fiber) &&
      (q.qualifier !== 'recycled' || c.isRecycled) &&
      (q.qualifier !== 'organic' || c.isOrganic),
  );
  return round2(matched.reduce((s, c) => s + (c.sharePct ?? 0), 0));
}

/** Chuẩn hoá tên sợi tự do (vd từ LLM: "Nylon", "spandex", "bamboo") về tên chuẩn. */
export function normalizeFiberName(name: string): string {
  const folded = foldText(name);
  if (BAMBOO_RE.test(folded)) return classifyToken(name).fiber;
  const hit = findFiber(folded);
  return hit ? hit.def.fiber : folded;
}

/** Danh sách tên sợi chuẩn (cho UI/LLM schema). */
export const CANONICAL_FIBERS: readonly string[] = [...FIBERS.map((f) => f.fiber), 'bamboo'];
