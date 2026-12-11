/**
 * BM25 (Okapi) trên tập văn bản nhỏ (bộ quy tắc pháp lý ~50-150 điều khoản) và Reciprocal Rank Fusion
 * để gộp với kết quả tìm kiếm vector (pgvector). Hàm thuần, chạy trong bộ nhớ.
 */
import { foldText } from '../text';

const STOPWORDS = new Set(
  (
    'a an and are as at be been but by can could do does for from has have if in into is it its may must ' +
    'no not of on only or other such than that the their them then there these they this those to under ' +
    'was were when where which while who will with would same any all also more most each between'
  ).split(' '),
);

/** Tách từ: fold (bỏ dấu, chữ thường), giữ chữ/số, bỏ stopword và token 1 ký tự; cắt đuôi số nhiều đơn giản. */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const raw of foldText(text).split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

export interface Bm25Doc {
  id: string;
  text: string;
}

export interface Bm25Index {
  search(query: string, limit: number): { id: string; score: number }[];
}

export function buildBm25Index(docs: Bm25Doc[], opts: { k1?: number; b?: number } = {}): Bm25Index {
  const k1 = opts.k1 ?? 1.2;
  const b = opts.b ?? 0.75;
  const tokenized = docs.map((d) => ({ id: d.id, tokens: tokenize(d.text) }));
  const n = tokenized.length;
  const avgdl = n === 0 ? 0 : tokenized.reduce((s, d) => s + d.tokens.length, 0) / n;
  const df = new Map<string, number>();
  const tfs = tokenized.map((d) => {
    const tf = new Map<string, number>();
    for (const t of d.tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return { id: d.id, tf, len: d.tokens.length };
  });
  const idf = (t: string) => {
    const f = df.get(t) ?? 0;
    return Math.log(1 + (n - f + 0.5) / (f + 0.5));
  };

  return {
    search(query, limit) {
      const terms = [...new Set(tokenize(query))];
      if (terms.length === 0 || n === 0) return [];
      const scored = tfs
        .map((d) => {
          let score = 0;
          for (const t of terms) {
            const f = d.tf.get(t);
            if (!f) continue;
            score += (idf(t) * (f * (k1 + 1))) / (f + k1 * (1 - b + (b * d.len) / (avgdl || 1)));
          }
          return { id: d.id, score };
        })
        .filter((s) => s.score > 0)
        .sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : 1));
      return scored.slice(0, limit);
    },
  };
}

/**
 * Reciprocal Rank Fusion: score(d) = Σ 1 / (k + rank_i(d)), rank tính từ 1.
 * k = 60 theo Cormack và cộng sự (2009). Trả về id theo điểm giảm dần.
 */
export function reciprocalRankFusion(rankings: string[][], k = 60): { id: string; score: number }[] {
  const score = new Map<string, number>();
  for (const list of rankings) {
    list.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1)));
  }
  return [...score.entries()]
    .map(([id, s]) => ({ id, score: s }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}
