/**
 * Thẩm định ba nhánh trên Postgres thật (đã migrate tới 0011 và đã seed rules + chứng nhận):
 *   TEST_DATABASE_URL=postgres://... pnpm --filter @cnqt/api test
 * Kiểm tra lưu verifications dưới role app_api (RLS), cập nhật kết luận claim, audit, hàm app.match_rules
 * và ràng buộc legal_citation_in_retrieved.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ListingDetail } from '@cnqt/shared';
import { createDatabase } from '../src/db/pool';
import { withTenant } from '../src/db/tx';
import { createPgListingStore } from '../src/modules/listings/store';
import { DEFAULT_MODEL } from '../src/modules/llm/structured';
import { EMBEDDING_DIM } from '../src/modules/verification/embedder';
import { createLegalJudgeWith } from '../src/modules/verification/legal-judge';
import { createListingVerifier } from '../src/modules/verification/service';
import { createPgVerificationStore } from '../src/modules/verification/store';
import { memoryStore, signUserToken, testApp } from './helpers';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('thẩm định ba nhánh trên Postgres (cần TEST_DATABASE_URL)', { timeout: 60_000 }, () => {
  const database = url
    ? createDatabase({ DATABASE_URL: url, DATABASE_SSL: true, DATABASE_POOL_MAX: 4 })
    : null;
  const db = database?.db as NonNullable<typeof database>['db'];
  const userId = randomUUID();
  let tenantId = '';
  let app: FastifyInstance;
  let close: () => Promise<unknown>;
  let token = '';

  beforeAll(async () => {
    const t = await db
      .insertInto('tenants')
      .values({
        name: `verification-db-test ${new Date().toISOString()}`,
        type: 'marketplace',
        settings: JSON.stringify({ tau: 3, topK: 3 }),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    tenantId = t.id;
    const listingStore = createPgListingStore(db);
    const listingVerifier = createListingVerifier({
      store: createPgVerificationStore(db, listingStore),
      judge: createLegalJudgeWith(null, { model: DEFAULT_MODEL, effort: 'none' }, 'test'),
      // Vector hằng: đủ để chạy app.match_rules nếu rule đã có embedding
      embedder: {
        embed: async (texts) => ({
          embeddings: texts.map(() => Array(EMBEDDING_DIM).fill(0.05)),
          model: 'test',
        }),
      },
    });
    const built = await testApp(
      memoryStore({ [userId]: { tenantId, role: 'analyst', isPlatformAdmin: false } }, {}),
      { CLAIM_DETECTOR: 'heuristic' },
      { listingStore, listingVerifier },
    );
    app = built.app;
    close = built.close;
    token = await signUserToken(userId);
  });

  afterAll(async () => {
    await close?.();
    await database?.close();
  });

  it('lưu kết quả ba nhánh, kết luận claim và audit; verify chạy lại thay thế kết quả cũ', async () => {
    const payload = {
      externalId: `VDB-${randomUUID()}`,
      title: 'Recycled Polyester Puffer Jacket',
      description: 'Carbon neutral thanks to offsetting. An eco-friendly choice.',
      composition: '20% recycled polyester, 80% polyester',
      certifications: [{ label: 'GRS', licenseNo: 'DEMO-GRS-0201' }, { label: 'Eco Certified' }],
      brand: 'Lumi Threads',
    };
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/analyze',
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
    expect(res.statusCode).toBe(200);
    const d = res.json<ListingDetail>();
    expect(d.verifiedAt).not.toBeNull();
    expect(d.verification).toMatchObject({ judge: 'heuristic', topK: 3, tau: 3 });

    const attr = d.verifications.find((v) => v.branch === 'attribute');
    expect(attr).toMatchObject({ verdict: 'potentially_misleading', reason: 'exceeds_tau', deltaF: 80 });
    for (const v of d.verifications.filter(
      (x) => x.branch === 'legal' && x.verdict !== 'insufficient_info',
    )) {
      expect(v.retrieved.some((r) => r.id === v.rule?.id)).toBe(true);
    }
    expect(d.claims.some((c) => c.finalVerdict === 'potentially_misleading' && c.needsReview)).toBe(true);

    const rows = await db.selectFrom('verifications').select('id').where('listing_id', '=', d.id).execute();
    expect(rows).toHaveLength(d.verifications.length);

    const again = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${d.id}/verify`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(again.statusCode).toBe(200);
    const rows2 = await db.selectFrom('verifications').select('id').where('listing_id', '=', d.id).execute();
    expect(rows2).toHaveLength(d.verifications.length);

    const audit = await db
      .selectFrom('audit_logs')
      .select('action')
      .where('tenant_id', '=', tenantId)
      .where('entity_id', '=', d.id)
      .execute();
    expect(audit.filter((a) => a.action === 'listing.verify')).toHaveLength(2);
  });

  it('DB từ chối kết luận pháp lý trích rule ngoài tập truy xuất', async () => {
    const two = await db.selectFrom('rules').select('id').limit(2).execute();
    const listing = await withTenant(db, { tenantId }, (trx) =>
      trx.selectFrom('listings').select('id').executeTakeFirstOrThrow(),
    );
    if (two.length < 2) return; // DB test chưa seed rules
    await expect(
      withTenant(db, { tenantId }, (trx) =>
        trx
          .insertInto('verifications')
          .values({
            tenant_id: tenantId,
            listing_id: listing.id,
            branch: 'legal',
            verdict: 'potentially_misleading',
            rule_id: two[0]!.id,
            retrieved_rule_ids: [two[1]!.id],
          })
          .execute(),
      ),
    ).rejects.toThrow(/legal_citation_in_retrieved/);
    // app.match_rules chạy được dưới role app_api
    await withTenant(db, { tenantId }, (trx) =>
      sql`select * from app.match_rules(${`[${Array(EMBEDDING_DIM).fill(0.05).join(',')}]`}::extensions.vector, 'C1_generic'::public.claim_type, 3)`.execute(
        trx,
      ),
    );
  });
});
