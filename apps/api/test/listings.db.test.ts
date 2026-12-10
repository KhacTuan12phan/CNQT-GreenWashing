/**
 * Integration test endpoint analyze trên Postgres thật (đã migrate tới 0009):
 *   TEST_DATABASE_URL=postgres://... pnpm --filter @cnqt/api test
 * Dùng DB riêng cho test: test tạo một tenant mới mỗi lần chạy. Audit log là append-only (không xoá được),
 * nên dữ liệu test được giữ lại trong DB test.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ListingDetail, ListingListResponse } from '@cnqt/shared';
import { createDatabase } from '../src/db/pool';
import { createPgListingStore } from '../src/modules/listings/store';
import { memoryStore, signUserToken, testApp } from './helpers';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('POST /api/v1/listings/analyze trên Postgres (cần TEST_DATABASE_URL)', { timeout: 60_000 }, () => {
  const database = url ? createDatabase({ DATABASE_URL: url, DATABASE_SSL: true, DATABASE_POOL_MAX: 4 }) : null;
  const db = database?.db as NonNullable<typeof database>['db'];
  const userId = randomUUID();
  let tenantId = '';
  let app: FastifyInstance;
  let close: () => Promise<unknown>;
  let token = '';

  beforeAll(async () => {
    const t = await db
      .insertInto('tenants')
      .values({ name: `listings-db-test ${new Date().toISOString()}`, type: 'marketplace' })
      .returning('id')
      .executeTakeFirstOrThrow();
    tenantId = t.id;
    const built = await testApp(
      memoryStore({ [userId]: { tenantId, role: 'analyst', isPlatformAdmin: false } }, {}),
      {},
      { listingStore: createPgListingStore(db) },
    );
    app = built.app;
    close = built.close;
    token = await signUserToken(userId);
  });

  afterAll(async () => {
    await close?.();
    await database?.close();
  });

  it('persists fibers, claims, certifications and an audit row; re-analysis replaces derived rows', async () => {
    const payload = {
      externalId: `DB-${randomUUID()}`,
      sellerExternalId: 'S-DB',
      title: 'Bamboo Lounge Set',
      description: 'Eco-friendly and biodegradable. OEKO-TEX certified.',
      bullets: ['Soft bamboo fabric'],
      composition: '95% bamboo, 5% spandex',
      certifications: [{ label: 'OEKO-TEX Standard 100', licenseNo: '21.HCN.12345' }],
    };
    const res = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: { authorization: `Bearer ${token}` }, payload });
    expect(res.statusCode).toBe(200);
    const d = res.json<ListingDetail>();
    expect(d.sellerExternalId).toBe('S-DB');
    expect(d.fibers.components[0]).toMatchObject({ fiber: 'viscose', bambooMarketing: true, sharePct: 95 });
    expect(d.fibers.warnings.map((w) => w.code)).toContain('bamboo_unqualified');
    expect(d.claims.length).toBeGreaterThanOrEqual(3);
    expect(d.certifications[0]).toMatchObject({ rawLabel: 'OEKO-TEX Standard 100', licenseNo: '21.HCN.12345', claimId: null });

    const audit = await db
      .selectFrom('audit_logs')
      .select(['action', 'actor_user_id', 'hash'])
      .where('tenant_id', '=', tenantId)
      .where('entity_id', '=', d.id)
      .execute();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'listing.analyze', actor_user_id: userId });

    const again = await app.inject({ method: 'POST', url: `/api/v1/listings/${d.id}/analyze`, headers: { authorization: `Bearer ${token}` } });
    expect(again.statusCode).toBe(200);
    const d2 = again.json<ListingDetail>();
    expect(d2.claims.length).toBe(d.claims.length);
    expect(d2.certifications.filter((c) => c.claimId === null)).toHaveLength(1);
    const nClaims = await db.selectFrom('claims').select((eb) => eb.fn.countAll<string>().as('n')).where('listing_id', '=', d.id).executeTakeFirst();
    expect(Number(nClaims?.n)).toBe(d.claims.length);

    const list = await app.inject({ method: 'GET', url: '/api/v1/listings?claimType=C5_end_of_life', headers: { authorization: `Bearer ${token}` } });
    expect(list.json<ListingListResponse>().items.map((i) => i.id)).toContain(d.id);
  });
});
