import { randomUUID } from 'node:crypto';
import { localizeListing, type ListingDetail, type ListingInput } from '@cnqt/shared';
import type { AuditActor, AuditEntry } from '../src/lib/audit';
import type { LlmCallRecord } from '../src/modules/llm/structured';
import { derivedCertifications, listingLanguages, sortClaims, type ListingStore } from '../src/modules/listings/store';

interface Stored {
  tenantId: string;
  input: ListingInput;
  detail: ListingDetail;
}

/** ListingStore trong bộ nhớ - mô phỏng cách ly tenant như RLS để test tầng HTTP + pipeline. */
export function memoryListingStore(opts: { quota?: Record<string, number> } = {}) {
  const listings = new Map<string, Stored>();
  const llmCalls: (LlmCallRecord & { id: string; tenantId: string })[] = [];
  const audits: (AuditEntry & AuditActor)[] = [];
  const quotaUsed: Record<string, number> = {};

  const store: ListingStore = {
    async consumeQuota(apiKeyId, units) {
      const limit = opts.quota?.[apiKeyId];
      const used = (quotaUsed[apiKeyId] ?? 0) + units;
      if (limit !== undefined && used > limit) {
        const { Errors } = await import('../src/lib/errors');
        throw Errors.quotaExceeded();
      }
      quotaUsed[apiKeyId] = used;
      return used;
    },
    async logLlmCall(ctx, rec) {
      const id = randomUUID();
      llmCalls.push({ ...rec, id, tenantId: ctx.tenantId });
      return id;
    },
    async saveAnalysis(ctx, actor, args) {
      let id = args.listingId ?? null;
      if (!id && args.input.externalId) {
        for (const [k, v] of listings) if (v.tenantId === ctx.tenantId && v.input.externalId === args.input.externalId) id = k;
      }
      const created = id === null;
      const prev = id ? listings.get(id) : undefined;
      id ??= randomUUID();
      const claims = args.claims.map(({ llmCallId: _llm, ...c }) => ({ ...c, id: randomUUID(), finalVerdict: null, needsReview: false }));
      const { input } = args;
      const detail: ListingDetail = {
        id,
        externalId: input.externalId ?? null,
        sellerExternalId: input.sellerExternalId ?? null,
        language: input.language,
        languages: listingLanguages(input.language, input.translations),
        translations: input.translations,
        title: input.title,
        description: input.description,
        bullets: input.bullets,
        badges: input.badges,
        composition: input.composition,
        price: input.price ?? null,
        currency: input.currency,
        brand: input.brand ?? null,
        category: input.category ?? null,
        reviewCount: input.reviewCount ?? null,
        estRevenue: input.estRevenue ?? null,
        status: 'completed',
        isSynthetic: false,
        createdAt: prev?.detail.createdAt ?? new Date().toISOString(),
        analyzedAt: new Date().toISOString(),
        analysis: args.meta,
        verifiedAt: null,
        verification: {},
        verifications: [],
        fibers: { components: args.fibers.components, totals: args.fibers.totals, warnings: args.fibers.warnings },
        claims: sortClaims(claims),
        certifications: [
          ...input.certifications.map((c) => ({ id: randomUUID(), rawLabel: c.label, licenseNo: c.licenseNo ?? null, claimId: null })),
          ...derivedCertifications(
            input.certifications,
            args.claims.map((claim, index) => ({ index, claim })).filter((x) => x.claim.language === input.language),
          ).map((d) => ({ id: randomUUID(), rawLabel: d.label, licenseNo: null, claimId: claims[d.index]!.id })),
        ],
        assets: input.imageUrls.map((url) => ({ id: randomUUID(), kind: 'product' as const, url, width: null, height: null })),
      };
      listings.set(id, { tenantId: ctx.tenantId, input, detail });
      audits.push({
        ...actor,
        action: args.listingId ? 'listing.reanalyze' : created ? 'listing.analyze' : 'listing.analyze_update',
        entityType: 'listing',
        entityId: id,
        after: { claimCount: args.claims.length, llmCallId: args.llmCallId },
      });
      return { id, created };
    },
    async getDetail(ctx, id) {
      const s = listings.get(id);
      return s && s.tenantId === ctx.tenantId ? s.detail : null;
    },
    async list(ctx, q) {
      const all = [...listings.values()]
        .filter((s) => s.tenantId === ctx.tenantId)
        .filter((s) => !q.q || s.detail.title.toLowerCase().includes(q.q.toLowerCase()))
        .filter((s) => !q.claimType || s.detail.claims.some((c) => c.type === q.claimType));
      return {
        items: all.slice(q.offset, q.offset + q.limit).map((s) => {
          const shown = localizeListing(s.detail, q.lang ?? s.detail.language);
          return {
          id: s.detail.id,
          externalId: s.detail.externalId,
          language: s.detail.language,
          languages: s.detail.languages,
          displayLanguage: shown.language,
          title: shown.title,
          brand: s.detail.brand,
          category: s.detail.category,
          status: s.detail.status,
          isSynthetic: s.detail.isSynthetic,
          createdAt: s.detail.createdAt,
          analyzedAt: s.detail.analyzedAt,
          claimCount: shown.claims.length,
          claimTypes: [...new Set(shown.claims.map((c) => c.type))].sort(),
          };
        }),
        total: all.length,
        limit: q.limit,
        offset: q.offset,
      };
    },
    async loadInput(ctx, id) {
      const s = listings.get(id);
      return s && s.tenantId === ctx.tenantId ? s.input : null;
    },
    async addAsset(ctx, actor, listingId, asset) {
      const s = listings.get(listingId);
      if (!s || s.tenantId !== ctx.tenantId) return null;
      const a = { id: randomUUID(), kind: asset.kind, url: asset.secureUrl, width: asset.width, height: asset.height };
      s.detail.assets.push(a);
      audits.push({ ...actor, action: 'listing.asset_add', entityType: 'listing_asset', entityId: a.id });
      return a;
    },
  };
  return { store, listings, llmCalls, audits, quotaUsed };
}
