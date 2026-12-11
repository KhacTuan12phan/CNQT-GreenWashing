import { sql, type Kysely } from 'kysely';
import type {
  ClaimType,
  Jurisdiction,
  ListingDetail,
  RegistryRecord,
  RetrievalHit,
  RuleDoc,
  RuleSource,
  SchemeInfo,
  TenantSettings,
  Verdict,
  VerificationJudge,
  VerificationMeta,
  VerificationReason,
  VerifyBranch,
} from '@cnqt/shared';
import type { DB } from '../../db/types';
import { withTenant, type TenantContext } from '../../db/tx';
import { writeAudit, type AuditActor } from '../../lib/audit';
import type { LlmCallRecord } from '../llm/structured';
import type { ListingStore } from '../listings/store';

export interface RuleRecord extends RuleDoc {
  source: RuleSource;
  sourceUrl: string | null;
  hasEmbedding: boolean;
}

export interface NewVerification {
  claimId: string | null;
  branch: VerifyBranch;
  verdict: Verdict;
  judge: VerificationJudge;
  reason: VerificationReason;
  rationale: string | null;
  confidence: number | null;
  deltaF: number | null;
  tau: number | null;
  ruleId: string | null;
  retrieved: RetrievalHit[];
  citationValid: boolean | null;
  evidence: Record<string, unknown>;
  llmCallId: string | null;
}

export interface VerificationRun {
  meta: VerificationMeta;
  rows: NewVerification[];
  claims: { claimId: string; finalVerdict: Verdict | null; needsReview: boolean }[];
}

/** Lưu trữ cho thẩm định ba nhánh (bản Postgres; test dùng bản bộ nhớ). */
export interface VerificationStore {
  getDetail(ctx: TenantContext, listingId: string): Promise<ListingDetail | null>;
  tenantSettings(ctx: TenantContext): Promise<Partial<TenantSettings>>;
  rules(ctx: TenantContext): Promise<RuleRecord[]>;
  schemes(ctx: TenantContext): Promise<SchemeInfo[]>;
  /** Sổ đăng ký: các hồ sơ chứng nhận khớp (hệ thống, số giấy phép) - chung và riêng tenant. */
  registry(ctx: TenantContext, keys: { schemeId: string; licenseNo: string }[]): Promise<RegistryRecord[]>;
  /** id rule áp dụng cho loại claim, theo khoảng cách cosine tăng dần tới embedding truy vấn. */
  denseRank(ctx: TenantContext, embedding: number[], claimType: ClaimType, limit: number): Promise<string[]>;
  logLlmCall(ctx: TenantContext, rec: LlmCallRecord): Promise<string>;
  save(ctx: TenantContext, actor: AuditActor, listingId: string, run: VerificationRun): Promise<void>;
}

const dateStr = (d: Date | string | null): string | null =>
  d === null ? null : d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);

export function toVectorLiteral(v: number[]): string {
  return `[${v.map((x) => (Number.isFinite(x) ? x : 0)).join(',')}]`;
}

export function createPgVerificationStore(db: Kysely<DB>, listings: ListingStore): VerificationStore {
  return {
    getDetail: (ctx, id) => listings.getDetail(ctx, id),

    async tenantSettings(ctx) {
      return withTenant(db, ctx, async (trx) => {
        const t = await trx
          .selectFrom('tenants')
          .select('settings')
          .where('id', '=', ctx.tenantId)
          .executeTakeFirst();
        const s = t?.settings;
        return ((typeof s === 'string' ? JSON.parse(s) : s) ?? {}) as Partial<TenantSettings>;
      });
    },

    async rules(ctx) {
      return withTenant(db, ctx, async (trx) => {
        const rows = await trx
          .selectFrom('rules')
          .select([
            'id',
            'rule_code',
            'source',
            'jurisdiction',
            'article_ref',
            'title',
            'body',
            'claim_types',
            'source_url',
            sql<boolean>`embedding is not null`.as('has_embedding'),
          ])
          .where('active', '=', true)
          .orderBy('rule_code')
          .execute();
        return rows.map((r) => ({
          id: r.id,
          code: r.rule_code,
          title: r.title,
          body: r.body,
          articleRef: r.article_ref,
          jurisdiction: r.jurisdiction as Jurisdiction,
          claimTypes: r.claim_types,
          source: r.source,
          sourceUrl: r.source_url,
          hasEmbedding: r.has_embedding,
        }));
      });
    },

    async schemes(ctx) {
      return withTenant(db, ctx, async (trx) => {
        const rows = await trx
          .selectFrom('certification_schemes')
          .select(['id', 'code', 'name', 'aliases', 'covers'])
          .execute();
        return rows;
      });
    },

    async registry(ctx, keys) {
      if (keys.length === 0) return [];
      return withTenant(db, ctx, async (trx) => {
        const rows = await trx
          .selectFrom('certifications')
          .selectAll()
          .where((eb) =>
            eb.or(
              keys.map((k) =>
                eb.and([
                  eb('scheme_id', '=', k.schemeId),
                  eb(sql`upper(license_no)`, '=', k.licenseNo.toUpperCase()),
                ]),
              ),
            ),
          )
          .execute();
        return rows.map((r) => ({
          schemeId: r.scheme_id,
          licenseNo: r.license_no,
          holderName: r.holder_name,
          scope: r.scope,
          status: r.status,
          validFrom: dateStr(r.valid_from),
          validTo: dateStr(r.valid_to),
          isDemo: r.is_demo,
          tenantOwned: r.tenant_id !== null,
        }));
      });
    },

    async denseRank(ctx, embedding, claimType, limit) {
      return withTenant(db, ctx, async (trx) => {
        const res = await sql<{ id: string }>`
          select id from app.match_rules(${toVectorLiteral(embedding)}::extensions.vector, ${claimType}::public.claim_type, ${limit})
        `.execute(trx);
        return res.rows.map((r) => r.id);
      });
    },

    logLlmCall: (ctx, rec) => listings.logLlmCall(ctx, rec),

    async save(ctx, actor, listingId, run) {
      await withTenant(db, ctx, async (trx) => {
        const before = await trx
          .selectFrom('verifications')
          .select(['branch', 'verdict'])
          .where('listing_id', '=', listingId)
          .execute();
        await trx.deleteFrom('verifications').where('listing_id', '=', listingId).execute();
        if (run.rows.length > 0) {
          await trx
            .insertInto('verifications')
            .values(
              run.rows.map((r) => ({
                tenant_id: ctx.tenantId,
                listing_id: listingId,
                claim_id: r.claimId,
                branch: r.branch,
                verdict: r.verdict,
                judge: r.judge,
                reason: r.reason,
                rationale: r.rationale,
                confidence: r.confidence,
                delta_f: r.deltaF,
                tau: r.tau,
                rule_id: r.ruleId,
                retrieved_rule_ids: r.retrieved.map((h) => h.id),
                retrieval: JSON.stringify(r.retrieved),
                citation_valid: r.citationValid,
                evidence: JSON.stringify(r.evidence),
                llm_call_id: r.llmCallId,
              })),
            )
            .execute();
        }
        for (const c of run.claims) {
          await trx
            .updateTable('claims')
            .set({ final_verdict: c.finalVerdict, needs_review: c.needsReview })
            .where('id', '=', c.claimId)
            .where('listing_id', '=', listingId)
            .execute();
        }
        await trx
          .updateTable('listings')
          .set({ verified_at: new Date(), verification_meta: JSON.stringify(run.meta) })
          .where('id', '=', listingId)
          .execute();

        const count = (rows: { verdict: Verdict }[], v: Verdict) =>
          rows.filter((r) => r.verdict === v).length;
        await writeAudit(trx, actor, {
          action: 'listing.verify',
          entityType: 'listing',
          entityId: listingId,
          before: before.length > 0 ? { verifications: before.length } : undefined,
          after: {
            verifications: run.rows.length,
            potentiallyMisleading: count(run.rows, 'potentially_misleading'),
            substantiated: count(run.rows, 'substantiated'),
            insufficientInfo: count(run.rows, 'insufficient_info'),
            needsReview: run.claims.filter((c) => c.needsReview).length,
            judge: run.meta.judge,
            retrieval: run.meta.retrieval,
            llmCallId: run.meta.llmCallId ?? null,
          },
        });
      });
    },
  };
}
