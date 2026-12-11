import {
  aggregateVerdicts,
  buildRetrievalQuery,
  checkCertification,
  checkClaimCoverage,
  extractLicenseNo,
  JURISDICTIONS,
  linkCertificationClaim,
  matchScheme,
  retrieveRules,
  tenantSettingsSchema,
  verifyAttribute,
  type BranchFinding,
  type ClaimForVerification,
  type Jurisdiction,
  type ListingDetail,
  type RetrievalHit,
  type VerificationMeta,
} from '@cnqt/shared';
import type { TenantContext } from '../../db/tx';
import type { AuditActor } from '../../lib/audit';
import type { Embedder } from './embedder';
import type { LegalJudge } from './legal-judge';
import type { NewVerification, RuleRecord, VerificationRun, VerificationStore } from './store';

export const VERIFICATION_VERSION = 'verify-2026.12.1';

export interface VerifyDeps {
  store: VerificationStore;
  judge: LegalJudge;
  /** null = không có dịch vụ ML: nhánh pháp lý chỉ dùng BM25. */
  embedder: Embedder | null;
  now?: () => Date;
}

/** Bộ thẩm định gắn vào luồng phân tích (G2 → G3). */
export interface ListingVerifier {
  verify(ctx: TenantContext, actor: AuditActor, listingId: string): Promise<ListingDetail | null>;
}

export function createListingVerifier(deps: VerifyDeps): ListingVerifier {
  return { verify: (ctx, actor, id) => verifyListing(deps, ctx, actor, id) };
}

const DENSE_LIMIT = 40;

function toClaimInput(c: ListingDetail['claims'][number]): ClaimForVerification {
  return {
    id: c.id,
    type: c.type,
    text: c.text,
    specificity: c.specificity,
    targetFiber: c.targetFiber,
    targetQualifier: c.targetQualifier,
    claimedSharePct: c.claimedSharePct,
    shareImplied: c.shareImplied,
    cues: c.cues,
  };
}

/**
 * Thẩm định ba nhánh cho một sản phẩm đã phân tích:
 *  (a) nhất quán thuộc tính: Δf = s_claim − s_stated so với τ của tenant;
 *  (b) chứng nhận: khớp hệ thống, tra số giấy phép trong sổ đăng ký, trạng thái, hiệu lực, phạm vi phủ;
 *  (c) pháp lý: truy xuất BM25 + pgvector (RRF) top-k theo từng khu vực → LLM giám khảo (hoặc bộ luật dự phòng),
 *      chỉ được trích rule trong tập truy xuất.
 * Gộp kết quả thành kết luận gợi ý cho từng claim và đánh dấu claim cần con người rà soát.
 */
export async function verifyListing(
  deps: VerifyDeps,
  ctx: TenantContext,
  actor: AuditActor,
  listingId: string,
): Promise<ListingDetail | null> {
  const started = performance.now();
  const detail = await deps.store.getDetail(ctx, listingId);
  if (!detail) return null;

  const settings = tenantSettingsSchema.partial().parse(await deps.store.tenantSettings(ctx));
  const tau = settings.tau ?? 3;
  const topK = settings.topK ?? 5;
  const jurisdictions: Jurisdiction[] = settings.jurisdictions?.length
    ? settings.jurisdictions
    : [...JURISDICTIONS];
  const today = (deps.now?.() ?? new Date()).toISOString().slice(0, 10);
  const claims = detail.claims.map(toClaimInput);

  // (a) Nhất quán thuộc tính
  const attribute = claims
    .map((c) => verifyAttribute(c, detail.fibers.components, tau))
    .filter((f): f is BranchFinding => f !== null);

  // (b) Chứng nhận
  const schemes = await deps.store.schemes(ctx);
  const keys = detail.certifications
    .map((c) => ({ scheme: matchScheme(c.rawLabel, schemes), licenseNo: extractLicenseNo(c) }))
    .filter((k) => k.scheme && k.licenseNo)
    .map((k) => ({ schemeId: k.scheme!.id, licenseNo: k.licenseNo! }));
  const registry = await deps.store.registry(ctx, keys);
  const certChecks = detail.certifications.map((c) =>
    checkCertification(c, {
      schemes,
      registry,
      brand: detail.brand,
      today,
      claimId: linkCertificationClaim(c, claims),
    }),
  );
  const coverage = claims
    .map((c) => checkClaimCoverage(c, certChecks))
    .filter((f): f is BranchFinding => f !== null);
  const certification = [...certChecks.map((c) => c.finding), ...coverage];

  // (c) Truy xuất rule cho từng claim
  const rules = await deps.store.rules(ctx);
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const queries = claims.map(buildRetrievalQuery);
  let denseRanks: (string[] | null)[] = claims.map(() => null);
  let retrievalNote: string | null = null;
  if (claims.length > 0) {
    if (!deps.embedder) retrievalNote = 'ml_disabled';
    else if (!rules.some((r) => r.hasEmbedding)) retrievalNote = 'rules_not_embedded';
    else {
      try {
        const { embeddings } = await deps.embedder.embed(queries);
        denseRanks = await Promise.all(
          claims.map((c, i) => deps.store.denseRank(ctx, embeddings[i]!, c.type, DENSE_LIMIT)),
        );
      } catch (err) {
        retrievalNote = err instanceof Error ? err.message.slice(0, 200) : 'embedding_failed';
      }
    }
  }
  const retrieval = claims.map((c, i) =>
    retrieveRules({
      rules,
      claimType: c.type,
      query: queries[i]!,
      jurisdictions,
      topK,
      dense: denseRanks[i],
    }),
  );
  const hybrid = denseRanks.some((d) => d !== null && d.length > 0);

  const findingsOf = (claimId: string) =>
    [...attribute, ...certification].filter((f) => f.claimId === claimId);
  const outcome = await deps.judge.judge({
    listing: { title: detail.title, brand: detail.brand, composition: detail.composition },
    items: claims.map((c, i) => ({
      claim: c,
      candidates: retrieval[i]!.map((h) => ruleById.get(h.id)).filter((r): r is RuleRecord => !!r),
      findings: findingsOf(c.id),
    })),
  });
  const llmCallId = outcome.llmCall ? await deps.store.logLlmCall(ctx, outcome.llmCall) : null;

  const rows: NewVerification[] = [
    ...[...attribute, ...certification].map((f) => ({
      claimId: f.claimId,
      branch: f.branch,
      verdict: f.verdict,
      judge: 'rule' as const,
      reason: f.reason,
      rationale: f.rationale,
      confidence: null,
      deltaF: f.deltaF,
      tau: f.tau,
      ruleId: null,
      retrieved: [] as RetrievalHit[],
      citationValid: null,
      evidence: f.evidence,
      llmCallId: null,
    })),
    ...claims.map((c, i) => {
      const j = outcome.judgements[i]!;
      const hits = retrieval[i]!;
      const rule = j.ruleCode
        ? (hits.map((h) => ruleById.get(h.id)).find((r) => r?.code === j.ruleCode) ?? null)
        : null;
      return {
        claimId: c.id,
        branch: 'legal' as const,
        // Ràng buộc DB: kết luận nhánh pháp lý phải trích rule trong tập truy xuất
        verdict: rule || j.verdict === 'insufficient_info' ? j.verdict : ('insufficient_info' as const),
        judge: j.judge,
        reason: j.reason,
        rationale: j.rationale || null,
        confidence: j.confidence,
        deltaF: null,
        tau: null,
        ruleId: rule?.id ?? null,
        retrieved: hits,
        citationValid: j.citationValid,
        evidence: { query: queries[i], jurisdictions, topK },
        llmCallId: j.judge === 'llm' ? llmCallId : null,
      };
    }),
  ];

  const claimResults = claims.map((c) => {
    const agg = aggregateVerdicts(rows.filter((r) => r.claimId === c.id));
    return { claimId: c.id, finalVerdict: agg.finalVerdict, needsReview: agg.needsReview };
  });

  const meta: VerificationMeta = {
    judge: outcome.judge,
    model: outcome.model,
    fallbackReason: outcome.fallbackReason,
    retrieval: hybrid ? 'hybrid' : 'bm25',
    retrievalNote: hybrid ? null : retrievalNote,
    llmCallId,
    jurisdictions,
    topK,
    tau,
    durationMs: Math.round(performance.now() - started),
    version: VERIFICATION_VERSION,
  };
  const run: VerificationRun = { meta, rows, claims: claimResults };
  await deps.store.save(ctx, actor, listingId, run);
  return deps.store.getDetail(ctx, listingId);
}
