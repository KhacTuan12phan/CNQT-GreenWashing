import { sql, type Kysely } from 'kysely';
import {
  foldText,
  parseFiberComposition,
  type AnalysisMeta,
  type Claim,
  type ContentLanguage,
  type DetectedClaim,
  type FiberAnalysis,
  type FiberParseResult,
  type ListingDetail,
  type ListingInput,
  type ListingListQuery,
  type ListingListResponse,
  type ListingTranslations,
  type RetrievedRule,
  type RuleRef,
  type Verification,
  type VerificationMeta,
} from '@cnqt/shared';
import type {
  ClaimRow,
  DB,
  FiberComponentRow,
  ListingAssetRow,
  ListingCertificationRow,
  ListingRow,
  RuleRow,
  VerificationRow,
} from '../../db/types';
import { withTenant, type TenantContext, type Trx } from '../../db/tx';
import { writeAudit, type AuditActor } from '../../lib/audit';
import { consumeApiKeyQuota } from '../api-keys/service';
import type { LlmCallRecord } from '../llm/structured';

export interface SaveAnalysisArgs {
  input: ListingInput & { language: ContentLanguage };
  inputHash: Buffer;
  fibers: FiberParseResult;
  /** Claim của mọi bản ngôn ngữ; llmCallId là lệnh gọi LLM đã sinh ra claim (null nếu heuristic). */
  claims: (DetectedClaim & { language: ContentLanguage; llmCallId: string | null })[];
  meta: AnalysisMeta;
  llmCallId: string | null;
  /** Phân tích lại một listing đã có (theo id). */
  listingId?: string;
}

export interface NewAsset {
  kind: 'product' | 'certificate';
  publicId: string;
  secureUrl: string;
  width: number | null;
  height: number | null;
}

export type ListingAsset = ListingDetail['assets'][number];

/** Lớp lưu trữ của module listings (bản Postgres + bản bộ nhớ cho test). */
export interface ListingStore {
  consumeQuota(apiKeyId: string, units: number): Promise<number>;
  logLlmCall(ctx: TenantContext, rec: LlmCallRecord): Promise<string>;
  saveAnalysis(ctx: TenantContext, actor: AuditActor, args: SaveAnalysisArgs): Promise<{ id: string; created: boolean }>;
  getDetail(ctx: TenantContext, id: string): Promise<ListingDetail | null>;
  list(ctx: TenantContext, q: ListingListQuery): Promise<ListingListResponse>;
  loadInput(ctx: TenantContext, id: string): Promise<ListingInput | null>;
  addAsset(ctx: TenantContext, actor: AuditActor, listingId: string, asset: NewAsset): Promise<ListingAsset | null>;
}

// ---------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------

const num = (v: string | number | null): number | null => (v === null ? null : Number(v));
const iso = (d: Date | string | null): string | null =>
  d === null ? null : d instanceof Date ? d.toISOString() : new Date(d).toISOString();

const SOURCE_ORDER = { title: 0, description: 1, bullet: 2, badge: 3, composition: 4 } as const;

export function sortClaims<T extends Pick<Claim, 'source' | 'sourceIndex' | 'spanStart'>>(claims: T[]): T[] {
  return [...claims].sort(
    (a, b) =>
      SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source] ||
      (a.sourceIndex ?? -1) - (b.sourceIndex ?? -1) ||
      a.spanStart - b.spanStart,
  );
}

export function toClaimDto(c: ClaimRow): Claim {
  return {
    id: c.id,
    language: c.language,
    type: c.type,
    source: c.source,
    sourceIndex: c.source_index,
    text: c.text,
    spanStart: c.span_start ?? 0,
    spanEnd: c.span_end ?? 0,
    specificity: num(c.specificity) ?? 0,
    targetFiber: c.target_fiber,
    targetQualifier: c.target_qualifier,
    claimedSharePct: num(c.claimed_share_pct),
    shareImplied: c.share_implied,
    cues: c.cues,
    confidence: num(c.confidence) ?? 0,
    rationale: c.rationale,
    detector: c.detector,
    finalVerdict: c.final_verdict,
    needsReview: c.needs_review,
  };
}

/** Thành phần sợi lấy từ DB (nguồn sự thật); cảnh báo tính lại từ chuỗi gốc bằng cùng parser. */
export function toFiberAnalysis(composition: string, rows: FiberComponentRow[]): FiberAnalysis {
  const parsed = parseFiberComposition(composition);
  const components = rows
    .sort((a, b) => a.ord - b.ord)
    .map((r) => ({
      ord: r.ord,
      part: (parsed.components.find((c) => c.ord === r.ord)?.part ?? null) as FiberAnalysis['components'][number]['part'],
      rawToken: r.raw_token,
      fiber: r.fiber,
      family: r.family,
      isRecycled: r.is_recycled,
      isOrganic: r.is_organic,
      sharePct: num(r.share_pct),
      bambooMarketing: r.bamboo_marketing,
    }));
  return { components, totals: parsed.totals, warnings: parsed.warnings };
}

export function toAssetDto(a: ListingAssetRow): ListingAsset {
  return { id: a.id, kind: a.kind, url: a.secure_url, width: a.width, height: a.height };
}

export type RuleRefRow = Pick<RuleRow, 'id' | 'rule_code' | 'title' | 'article_ref' | 'source' | 'jurisdiction' | 'source_url'>;

const json = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;

export function toRuleRef(r: RuleRefRow): RuleRef {
  return {
    id: r.id,
    code: r.rule_code,
    title: r.title,
    articleRef: r.article_ref,
    source: r.source,
    jurisdiction: r.jurisdiction,
    sourceUrl: r.source_url,
  };
}

export function toVerificationDto(v: VerificationRow, rules: Map<string, RuleRefRow>): Verification {
  const retrieval = json<{ id: string; score: number; via: ('bm25' | 'dense')[] }[]>(v.retrieval ?? []);
  const retrieved: RetrievedRule[] = v.retrieved_rule_ids
    .map((id) => {
      const r = rules.get(id);
      if (!r) return null;
      const hit = retrieval.find((h) => h.id === id);
      return { ...toRuleRef(r), score: hit?.score ?? 0, via: hit?.via ?? [] };
    })
    .filter((r): r is RetrievedRule => r !== null);
  const rule = v.rule_id ? rules.get(v.rule_id) : undefined;
  return {
    id: v.id,
    claimId: v.claim_id,
    branch: v.branch,
    verdict: v.verdict,
    judge: v.judge,
    reason: v.reason as Verification['reason'],
    rationale: v.rationale,
    confidence: num(v.confidence),
    deltaF: num(v.delta_f),
    tau: num(v.tau),
    rule: rule ? toRuleRef(rule) : null,
    retrieved,
    citationValid: v.citation_valid,
    evidence: json<Record<string, unknown>>(v.evidence ?? {}),
  };
}

/** Ngôn ngữ gốc trước, rồi các bản dịch có nội dung. */
export function listingLanguages(language: ContentLanguage, translations: ListingTranslations): ContentLanguage[] {
  return [language, ...(['vi', 'en'] as const).filter((x) => x !== language && translations[x])];
}

const BRANCH_ORDER = { attribute: 0, certification: 1, legal: 2 } as const;

export function toListingDetail(
  l: ListingRow,
  extra: {
    sellerExternalId: string | null;
    fibers: FiberComponentRow[];
    claims: ClaimRow[];
    certs: ListingCertificationRow[];
    assets: ListingAssetRow[];
    verifications?: VerificationRow[];
    rules?: Map<string, RuleRefRow>;
  },
): ListingDetail {
  const meta = (typeof l.analysis_meta === 'string' ? JSON.parse(l.analysis_meta) : l.analysis_meta) as AnalysisMeta;
  const rules = extra.rules ?? new Map<string, RuleRefRow>();
  const translations = json<ListingTranslations>(l.translations ?? {});
  return {
    id: l.id,
    externalId: l.external_id,
    sellerExternalId: extra.sellerExternalId,
    language: l.language,
    languages: listingLanguages(l.language, translations),
    translations,
    title: l.title,
    description: l.description,
    bullets: l.bullets,
    badges: l.badges,
    composition: l.composition_raw,
    price: num(l.price),
    currency: l.currency,
    brand: l.brand,
    category: l.category,
    reviewCount: l.review_count,
    estRevenue: num(l.est_revenue),
    status: l.status,
    isSynthetic: l.is_synthetic,
    createdAt: iso(l.created_at)!,
    analyzedAt: iso(l.analyzed_at),
    analysis: meta ?? {},
    verifiedAt: iso(l.verified_at ?? null),
    verification: json<VerificationMeta>(l.verification_meta ?? {}),
    verifications: (extra.verifications ?? [])
      .map((v) => toVerificationDto(v, rules))
      .sort((a, b) => BRANCH_ORDER[a.branch] - BRANCH_ORDER[b.branch]),
    fibers: toFiberAnalysis(l.composition_raw, extra.fibers),
    claims: sortClaims(extra.claims.map(toClaimDto)),
    certifications: extra.certs.map((c) => ({
      id: c.id,
      rawLabel: c.raw_label,
      licenseNo: c.license_no_raw,
      claimId: c.claim_id,
    })),
    assets: extra.assets.map(toAssetDto),
  };
}

/** Chứng nhận phát hiện trong văn bản (claim C3) chưa có trong danh sách khai báo → thêm dòng để thẩm định ở G3. */
export function derivedCertifications(
  declared: { label: string }[],
  claims: { index: number; claim: DetectedClaim }[],
): { index: number; label: string }[] {
  const declaredFolded = declared.map((d) => foldText(d.label)).filter(Boolean);
  const seen = new Set<string>();
  const out: { index: number; label: string }[] = [];
  for (const { index, claim } of claims) {
    if (claim.type !== 'C3_certification') continue;
    const f = foldText(claim.text);
    if (!f || seen.has(f)) continue;
    if (declaredFolded.some((d) => f.includes(d) || d.includes(f))) continue;
    seen.add(f);
    out.push({ index, label: claim.text.slice(0, 200) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Bản Postgres
// ---------------------------------------------------------------------------

async function loadDetail(trx: Trx, id: string): Promise<ListingDetail | null> {
  const l = await trx.selectFrom('listings').selectAll().where('id', '=', id).executeTakeFirst();
  if (!l) return null;
  const [seller, fibers, claims, certs, assets, verifications] = await Promise.all([
    l.seller_id
      ? trx.selectFrom('sellers').select('external_id').where('id', '=', l.seller_id).executeTakeFirst()
      : Promise.resolve(undefined),
    trx.selectFrom('fiber_components').selectAll().where('listing_id', '=', id).execute(),
    trx.selectFrom('claims').selectAll().where('listing_id', '=', id).execute(),
    trx.selectFrom('listing_certifications').selectAll().where('listing_id', '=', id).orderBy('created_at').execute(),
    trx.selectFrom('listing_assets').selectAll().where('listing_id', '=', id).orderBy('created_at').execute(),
    trx.selectFrom('verifications').selectAll().where('listing_id', '=', id).orderBy('created_at').execute(),
  ]);
  const ruleIds = [...new Set(verifications.flatMap((v) => [...(v.rule_id ? [v.rule_id] : []), ...v.retrieved_rule_ids]))];
  const ruleRows =
    ruleIds.length === 0
      ? []
      : await trx
          .selectFrom('rules')
          .select(['id', 'rule_code', 'title', 'article_ref', 'source', 'jurisdiction', 'source_url'])
          .where('id', 'in', ruleIds)
          .execute();
  return toListingDetail(l, {
    sellerExternalId: seller?.external_id ?? null,
    fibers,
    claims,
    certs,
    assets,
    verifications,
    rules: new Map(ruleRows.map((r) => [r.id, r])),
  });
}

export function createPgListingStore(db: Kysely<DB>): ListingStore {
  return {
    consumeQuota: (apiKeyId, units) => consumeApiKeyQuota(db, apiKeyId, units),

    async logLlmCall(ctx, rec) {
      return withTenant(db, ctx, async (trx) => {
        const row = await trx
          .insertInto('llm_calls')
          .values({
            tenant_id: ctx.tenantId,
            purpose: rec.purpose,
            model: rec.model,
            prompt_hash: rec.promptHash,
            schema_name: rec.schemaName,
            input_tokens: rec.inputTokens,
            output_tokens: rec.outputTokens,
            latency_ms: rec.latencyMs,
            cost_usd: rec.costUsd,
            status: rec.status,
            retries: rec.retries,
            error: rec.error,
            response: rec.response === null || rec.response === undefined ? null : JSON.stringify(rec.response),
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        return row.id;
      });
    },

    async saveAnalysis(ctx, actor, args) {
      const { input } = args;
      return withTenant(db, ctx, async (trx) => {
        // Người bán (chỉ mã định danh của doanh nghiệp, không phải dữ liệu cá nhân)
        let sellerId: string | null = null;
        if (input.sellerExternalId) {
          const s = await trx
            .insertInto('sellers')
            .values({ tenant_id: ctx.tenantId, external_id: input.sellerExternalId, name: input.brand ?? input.sellerExternalId })
            .onConflict((oc) => oc.columns(['tenant_id', 'external_id']).doUpdateSet((eb) => ({ external_id: eb.ref('excluded.external_id') })))
            .returning('id')
            .executeTakeFirstOrThrow();
          sellerId = s.id;
        }

        let listingId = args.listingId ?? null;
        if (!listingId && input.externalId) {
          const existing = await trx
            .selectFrom('listings')
            .select('id')
            .where('external_id', '=', input.externalId)
            .executeTakeFirst();
          listingId = existing?.id ?? null;
        }
        const created = listingId === null;

        const fields = {
          seller_id: sellerId,
          external_id: input.externalId ?? null,
          language: input.language,
          translations: JSON.stringify(input.translations),
          title: input.title,
          description: input.description,
          bullets: input.bullets,
          badges: input.badges,
          composition_raw: input.composition,
          price: input.price ?? null,
          currency: input.currency,
          brand: input.brand ?? null,
          category: input.category ?? null,
          review_count: input.reviewCount ?? null,
          est_revenue: input.estRevenue ?? null,
          status: 'completed' as const,
          input_hash: args.inputHash,
          analysis_meta: JSON.stringify(args.meta),
          analyzed_at: new Date(),
        };

        let before: unknown = undefined;
        if (listingId) {
          const prev = await trx
            .selectFrom('listings')
            .select(['id', 'input_hash', 'analysis_meta', 'analyzed_at'])
            .where('id', '=', listingId)
            .executeTakeFirst();
          if (!prev) throw new Error('listing không tồn tại');
          const prevClaims = await trx
            .selectFrom('claims')
            .select((eb) => eb.fn.countAll<number>().as('n'))
            .where('listing_id', '=', listingId)
            .executeTakeFirst();
          before = {
            inputHash: prev.input_hash?.toString('hex') ?? null,
            claimCount: Number(prevClaims?.n ?? 0),
            analyzedAt: iso(prev.analyzed_at),
          };
          await trx.updateTable('listings').set({ ...fields, updated_at: new Date() }).where('id', '=', listingId).execute();
          // Xoá dữ liệu suy diễn cũ; reviews giữ lại (claim_id → null) để không mất lịch sử rà soát
          await trx.deleteFrom('verifications').where('listing_id', '=', listingId).execute();
          await trx.deleteFrom('risk_scores').where('listing_id', '=', listingId).execute();
          await trx.deleteFrom('listing_certifications').where('listing_id', '=', listingId).execute();
          await trx.deleteFrom('claims').where('listing_id', '=', listingId).execute();
          await trx.deleteFrom('fiber_components').where('listing_id', '=', listingId).execute();
          await trx.deleteFrom('listing_assets').where('listing_id', '=', listingId).where('cloudinary_public_id', '=', 'external').execute();
        } else {
          const row = await trx
            .insertInto('listings')
            .values({ tenant_id: ctx.tenantId, ...fields })
            .returning('id')
            .executeTakeFirstOrThrow();
          listingId = row.id;
        }
        const id = listingId;

        if (args.fibers.components.length > 0) {
          await trx
            .insertInto('fiber_components')
            .values(
              args.fibers.components.map((c) => ({
                tenant_id: ctx.tenantId,
                listing_id: id,
                ord: c.ord,
                raw_token: c.rawToken,
                fiber: c.fiber,
                family: c.family,
                is_recycled: c.isRecycled,
                is_organic: c.isOrganic,
                share_pct: c.sharePct,
                bamboo_marketing: c.bambooMarketing,
              })),
            )
            .execute();
        }

        let claimIds: string[] = [];
        if (args.claims.length > 0) {
          const rows = await trx
            .insertInto('claims')
            .values(
              args.claims.map((c) => ({
                tenant_id: ctx.tenantId,
                listing_id: id,
                type: c.type,
                source: c.source,
                source_index: c.sourceIndex,
                text: c.text,
                span_start: c.spanStart,
                span_end: c.spanEnd,
                specificity: c.specificity,
                target_fiber: c.targetFiber,
                target_qualifier: c.targetQualifier,
                claimed_share_pct: c.claimedSharePct,
                share_implied: c.shareImplied,
                cues: c.cues,
                rationale: c.rationale,
                detector: c.detector,
                confidence: c.confidence,
                llm_call_id: c.llmCallId,
                language: c.language,
              })),
            )
            .returning('id')
            .execute();
          claimIds = rows.map((r) => r.id);
        }

        const certRows = [
          ...input.certifications.map((c) => ({ raw_label: c.label, license_no_raw: c.licenseNo ?? null, claim_id: null })),
          // Chỉ lấy chứng nhận từ bản gốc để không nhân đôi khi bản dịch nhắc lại cùng nhãn
          ...derivedCertifications(
            input.certifications,
            args.claims.map((claim, index) => ({ index, claim })).filter((x) => x.claim.language === input.language),
          ).map((d) => ({ raw_label: d.label, license_no_raw: null, claim_id: claimIds[d.index] ?? null })),
        ];
        if (certRows.length > 0) {
          await trx
            .insertInto('listing_certifications')
            .values(certRows.map((r) => ({ tenant_id: ctx.tenantId, listing_id: id, ...r })))
            .execute();
        }

        const external = input.imageUrls.filter(Boolean);
        if (external.length > 0) {
          await trx
            .insertInto('listing_assets')
            .values(
              external.map((url) => ({
                tenant_id: ctx.tenantId,
                listing_id: id,
                kind: 'product' as const,
                cloudinary_public_id: 'external',
                secure_url: url,
              })),
            )
            .execute();
        }

        await writeAudit(trx, actor, {
          action: args.listingId ? 'listing.reanalyze' : created ? 'listing.analyze' : 'listing.analyze_update',
          entityType: 'listing',
          entityId: id,
          before,
          after: {
            inputHash: args.inputHash.toString('hex'),
            language: input.language,
            languages: listingLanguages(input.language, input.translations),
            claimCount: args.claims.length,
            claimTypes: [...new Set(args.claims.map((c) => c.type))],
            detector: args.meta.detector,
            model: args.meta.model ?? null,
            llmCallId: args.llmCallId,
            fallbackReason: args.meta.fallbackReason ?? null,
            fiberWarnings: args.fibers.warnings.map((w) => w.code),
          },
        });
        return { id, created };
      });
    },

    getDetail: (ctx, id) => withTenant(db, ctx, (trx) => loadDetail(trx, id)),

    async list(ctx, q) {
      return withTenant(db, ctx, async (trx) => {
        let base = trx.selectFrom('listings as l');
        if (q.status) base = base.where('l.status', '=', q.status);
        if (q.q) {
          const like = `%${q.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
          base = base.where((eb) =>
            eb.or([
              eb('l.title', 'ilike', like),
              eb(sql<string>`l.translations->'vi'->>'title'`, 'ilike', like),
              eb(sql<string>`l.translations->'en'->>'title'`, 'ilike', like),
              eb('l.external_id', 'ilike', like),
              eb('l.brand', 'ilike', like),
            ]),
          );
        }
        if (q.claimType) {
          const t = q.claimType;
          base = base.where((eb) =>
            eb.exists(
              eb
                .selectFrom('claims as c')
                .select(sql`1`.as('one'))
                .whereRef('c.listing_id', '=', 'l.id')
                .where('c.type', '=', t),
            ),
          );
        }
        // Ngôn ngữ hiển thị của từng dòng: `lang` nếu sản phẩm có bản đó, không thì ngôn ngữ gốc
        const lang = q.lang ?? null;
        const display = sql<ContentLanguage>`(case when ${lang}::text is not null and (l.language = ${lang}::text or l.translations ? ${lang}::text) then ${lang}::text else l.language end)`;
        const [rows, total] = await Promise.all([
          base
            .select([
              'l.id',
              'l.external_id',
              'l.language',
              'l.translations',
              display.as('display_language'),
              'l.title',
              'l.brand',
              'l.category',
              'l.status',
              'l.is_synthetic',
              'l.created_at',
              'l.analyzed_at',
              sql<number>`(select count(*)::int from public.claims c where c.listing_id = l.id and c.language = ${display})`.as('claim_count'),
              sql<string[]>`(select coalesce(array_agg(distinct c.type::text order by c.type::text), '{}') from public.claims c where c.listing_id = l.id and c.language = ${display})`.as(
                'claim_types',
              ),
            ])
            .orderBy('l.created_at', 'desc')
            .orderBy('l.id')
            .limit(q.limit)
            .offset(q.offset)
            .execute(),
          base.select((eb) => eb.fn.countAll<string>().as('n')).executeTakeFirst(),
        ]);
        return {
          items: rows.map((r) => {
            const translations = json<ListingTranslations>(r.translations ?? {});
            const shown = r.display_language;
            return {
            id: r.id,
            externalId: r.external_id,
            language: r.language,
            languages: listingLanguages(r.language, translations),
            displayLanguage: shown,
            title: shown === r.language ? r.title : (translations[shown]?.title ?? r.title),
            brand: r.brand,
            category: r.category,
            status: r.status,
            isSynthetic: r.is_synthetic,
            createdAt: iso(r.created_at)!,
            analyzedAt: iso(r.analyzed_at),
            claimCount: Number(r.claim_count),
            claimTypes: r.claim_types as ListingListResponse['items'][number]['claimTypes'],
            };
          }),
          total: Number(total?.n ?? 0),
          limit: q.limit,
          offset: q.offset,
        };
      });
    },

    async loadInput(ctx, id) {
      return withTenant(db, ctx, async (trx) => {
        const l = await trx.selectFrom('listings').selectAll().where('id', '=', id).executeTakeFirst();
        if (!l) return null;
        const [seller, certs, assets] = await Promise.all([
          l.seller_id
            ? trx.selectFrom('sellers').select('external_id').where('id', '=', l.seller_id).executeTakeFirst()
            : Promise.resolve(undefined),
          trx
            .selectFrom('listing_certifications')
            .select(['raw_label', 'license_no_raw'])
            .where('listing_id', '=', id)
            .where('claim_id', 'is', null)
            .orderBy('created_at')
            .execute(),
          trx
            .selectFrom('listing_assets')
            .select('secure_url')
            .where('listing_id', '=', id)
            .where('cloudinary_public_id', '=', 'external')
            .execute(),
        ]);
        return {
          externalId: l.external_id ?? undefined,
          language: l.language,
          translations: json<ListingTranslations>(l.translations ?? {}),
          title: l.title,
          description: l.description,
          bullets: l.bullets,
          badges: l.badges,
          composition: l.composition_raw,
          certifications: certs.map((c) => ({ label: c.raw_label, licenseNo: c.license_no_raw ?? undefined })),
          price: num(l.price) ?? undefined,
          currency: l.currency,
          brand: l.brand ?? undefined,
          category: l.category ?? undefined,
          sellerExternalId: seller?.external_id ?? undefined,
          reviewCount: l.review_count ?? undefined,
          estRevenue: num(l.est_revenue) ?? undefined,
          imageUrls: assets.map((a) => a.secure_url),
        };
      });
    },

    async addAsset(ctx, actor, listingId, asset) {
      return withTenant(db, ctx, async (trx) => {
        const l = await trx.selectFrom('listings').select('id').where('id', '=', listingId).executeTakeFirst();
        if (!l) return null;
        const row = await trx
          .insertInto('listing_assets')
          .values({
            tenant_id: ctx.tenantId,
            listing_id: listingId,
            kind: asset.kind,
            cloudinary_public_id: asset.publicId,
            secure_url: asset.secureUrl,
            width: asset.width,
            height: asset.height,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await writeAudit(trx, actor, {
          action: 'listing.asset_add',
          entityType: 'listing_asset',
          entityId: row.id,
          after: { listingId, kind: asset.kind, publicId: asset.publicId },
        });
        return toAssetDto(row);
      });
    },
  };
}
