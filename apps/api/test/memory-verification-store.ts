import { randomUUID } from 'node:crypto';
import type { RegistryRecord, SchemeInfo, TenantSettings, Verification } from '@cnqt/shared';
import type { AuditActor } from '../src/lib/audit';
import type { LlmCallRecord } from '../src/modules/llm/structured';
import type { RuleRecord, VerificationRun, VerificationStore } from '../src/modules/verification/store';
import type { memoryListingStore } from './memory-listing-store';

type Mem = ReturnType<typeof memoryListingStore>;

/**
 * VerificationStore trong bộ nhớ, ghi kết quả vào chính các listing của memoryListingStore.
 * `dense` mô phỏng app.match_rules: trả id rule theo thứ tự cho sẵn (lọc theo loại claim); mặc định thứ tự ngược.
 */
export function memoryVerificationStore(
  mem: Mem,
  opts: {
    rules: RuleRecord[];
    schemes?: SchemeInfo[];
    registry?: RegistryRecord[];
    settings?: Partial<TenantSettings>;
    dense?: string[];
  },
) {
  const runs: { listingId: string; run: VerificationRun; actor: AuditActor }[] = [];
  const llmCalls: LlmCallRecord[] = [];
  const denseCalls: { claimType: string; dim: number }[] = [];
  const ruleRef = (id: string | null) => {
    const r = id ? opts.rules.find((x) => x.id === id) : undefined;
    return r
      ? {
          id: r.id,
          code: r.code,
          title: r.title,
          articleRef: r.articleRef,
          source: r.source,
          jurisdiction: r.jurisdiction,
          sourceUrl: r.sourceUrl,
        }
      : null;
  };

  const store: VerificationStore = {
    getDetail: (ctx, id) => mem.store.getDetail(ctx, id),
    tenantSettings: async () => opts.settings ?? {},
    rules: async () => opts.rules,
    schemes: async () => opts.schemes ?? [],
    registry: async (_ctx, keys) =>
      (opts.registry ?? []).filter((r) =>
        keys.some(
          (k) => k.schemeId === r.schemeId && k.licenseNo.toUpperCase() === r.licenseNo.toUpperCase(),
        ),
      ),
    denseRank: async (_ctx, embedding, claimType) => {
      denseCalls.push({ claimType, dim: embedding.length });
      // Mặc định: mọi rule đúng loại claim, theo thứ tự ngược với danh sách (khác thứ tự BM25)
      const order = opts.dense ?? [...opts.rules].reverse().map((r) => r.id);
      return order.filter((id) => opts.rules.find((r) => r.id === id)?.claimTypes.includes(claimType));
    },
    logLlmCall: async (_ctx, rec) => {
      llmCalls.push(rec);
      return randomUUID();
    },
    async save(ctx, actor, listingId, run) {
      const s = mem.listings.get(listingId);
      if (!s || s.tenantId !== ctx.tenantId) throw new Error('listing không thuộc tenant');
      runs.push({ listingId, run, actor });
      s.detail.verifiedAt = new Date().toISOString();
      s.detail.verification = run.meta;
      s.detail.verifications = run.rows.map((r): Verification => ({
        id: randomUUID(),
        claimId: r.claimId,
        branch: r.branch,
        verdict: r.verdict,
        judge: r.judge,
        reason: r.reason,
        rationale: r.rationale,
        confidence: r.confidence,
        deltaF: r.deltaF,
        tau: r.tau,
        rule: ruleRef(r.ruleId),
        retrieved: r.retrieved.map((h) => ({ ...ruleRef(h.id)!, score: h.score, via: h.via })),
        citationValid: r.citationValid,
        evidence: r.evidence,
      }));
      for (const c of run.claims) {
        const claim = s.detail.claims.find((x) => x.id === c.claimId);
        if (claim) Object.assign(claim, { finalVerdict: c.finalVerdict, needsReview: c.needsReview });
      }
    },
  };
  return { store, runs, llmCalls, denseCalls };
}

const rule = (
  code: string,
  jurisdiction: RuleRecord['jurisdiction'],
  claimTypes: RuleRecord['claimTypes'],
  title: string,
  body: string,
): RuleRecord => ({
  id: randomUUID(),
  code,
  title,
  body,
  articleRef: code,
  jurisdiction,
  claimTypes,
  source:
    jurisdiction === 'EU' ? 'EU_2024_825' : jurisdiction === 'UK' ? 'UK_CMA_GCC' : 'US_FTC_GREEN_GUIDES',
  sourceUrl: null,
  hasEmbedding: true,
});

/** Bộ rule nhỏ, đủ cho các tình huống trong test. */
export function testRules(): RuleRecord[] {
  return [
    rule(
      'EU-UCPD-ANNEXI-4a',
      'EU',
      ['C1_generic'],
      'Generic environmental claim without recognised excellent performance',
      'Generic environmental claims such as eco-friendly or green are prohibited unless recognised excellent environmental performance is demonstrated.',
    ),
    rule(
      'EU-UCPD-ANNEXI-4b',
      'EU',
      ['C2_material', 'C6_collection'],
      'Claim about whole product when only one aspect qualifies',
      'Making an environmental claim about the entire product when it concerns only a certain aspect of the product.',
    ),
    rule(
      'EU-UCPD-ANNEXI-4c',
      'EU',
      ['C4_climate'],
      'Climate-neutral claims based on offsetting',
      'Claiming that a product has a neutral, reduced or positive impact on the environment in terms of greenhouse gas emissions based on the offsetting of emissions.',
    ),
    rule(
      'EU-UCPD-ANNEXI-2a',
      'EU',
      ['C3_certification'],
      'Sustainability label not based on certification scheme',
      'Displaying a sustainability label which is not based on a certification scheme or not established by public authorities.',
    ),
    rule(
      'US-FTC-260.13(c)',
      'US',
      ['C2_material'],
      'Partially recycled content must be qualified',
      'Claims for products made partially from recycled material should be qualified with the amount or percentage of recycled content.',
    ),
    rule(
      'US-FTC-260.4(b)',
      'US',
      ['C1_generic'],
      'Unqualified general environmental benefit claims',
      'Marketers should not make unqualified general environmental benefit claims such as eco-friendly.',
    ),
    rule(
      'US-FTC-260.5',
      'US',
      ['C4_climate'],
      'Carbon offset claims',
      'Carbon offset claims require competent and reliable scientific evidence.',
    ),
  ];
}
