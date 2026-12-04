/**
 * Integration test cho endpoint analyze: chạy toàn bộ tầng HTTP (auth, scope, vai trò, hạn mức, validate,
 * serialize) + pipeline thật (parser sợi, bộ phát hiện claim, ghi log LLM, audit) trên ListingStore bộ nhớ.
 * Bản chạy trên Postgres thật nằm ở listings.db.test.ts (cần TEST_DATABASE_URL).
 */
import type Anthropic from '@anthropic-ai/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ListingDetail, ListingListResponse } from '@cnqt/shared';
import type { ApiKeyRecord } from '../src/auth/types';
import { createClaimDetector } from '../src/modules/claims/detector';
import { signCloudinaryParams } from '../src/modules/listings/cloudinary';
import { memoryStore, signUserToken, testApp, testEnv } from './helpers';
import { memoryListingStore } from './memory-listing-store';

const TENANT = '22222222-2222-4222-8222-222222222222';
const OTHER_TENANT = '66666666-6666-4666-8666-666666666666';
const ANALYST = '33333333-3333-4333-8333-333333333333';
const VIEWER = '44444444-4444-4444-8444-444444444444';
const OUTSIDER = '77777777-7777-4777-8777-777777777777';

const WRITE_KEY = 'cnqt_test_WRITEKEY_' + 'a'.repeat(32);
const READ_KEY = 'cnqt_test_READKEY1_' + 'b'.repeat(32);
const LIMITED_KEY = 'cnqt_test_LIMITED1_' + 'c'.repeat(32);
const WRITE_KEY_ID = '11111111-1111-4111-8111-111111111111';
const LIMITED_KEY_ID = '11111111-1111-4111-8111-111111111113';

const keyRec = (over: Partial<ApiKeyRecord>): ApiKeyRecord => ({
  id: WRITE_KEY_ID,
  tenantId: TENANT,
  prefix: 'cnqt_test_WRITEKEY',
  scopes: ['listings:write', 'listings:read'],
  rateLimitPerMin: 100,
  monthlyQuota: null,
  usedInPeriod: 0,
  periodStart: '2026-12-01',
  expiresAt: null,
  revokedAt: null,
  ...over,
});

const principals = memoryStore(
  {
    [ANALYST]: { tenantId: TENANT, role: 'analyst', isPlatformAdmin: false },
    [VIEWER]: { tenantId: TENANT, role: 'viewer', isPlatformAdmin: false },
    [OUTSIDER]: { tenantId: OTHER_TENANT, role: 'owner', isPlatformAdmin: false },
  },
  {
    [WRITE_KEY]: keyRec({}),
    [READ_KEY]: keyRec({ id: '11111111-1111-4111-8111-111111111112', prefix: 'cnqt_test_READKEY1', scopes: ['listings:read'] }),
    [LIMITED_KEY]: keyRec({ id: LIMITED_KEY_ID, prefix: 'cnqt_test_LIMITED1' }),
  },
);

const LISTING = {
  externalId: 'SKU-001',
  sellerExternalId: 'S-KITE',
  title: 'Recycled Polyester Puffer Jacket',
  description: 'Stay warm while saving the planet. Made with recycled materials. GOTS certified.',
  bullets: ['Eco-friendly fabric', 'Machine washable'],
  badges: ['Eco Certified'],
  composition: '20% recycled polyester, 80% polyester',
  certifications: [{ label: 'Eco Certified' }],
  price: 89,
  currency: 'eur',
};

let app: FastifyInstance;
let mem: ReturnType<typeof memoryListingStore>;
let close: () => Promise<unknown>;
let analystToken: string;
let viewerToken: string;
let outsiderToken: string;

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

beforeAll(async () => {
  mem = memoryListingStore({ quota: { [LIMITED_KEY_ID]: 1 } });
  const t = await testApp(
    principals,
    { CLOUDINARY_CLOUD_NAME: 'demo-cloud', CLOUDINARY_API_KEY: '123456', CLOUDINARY_API_SECRET: 'shh' },
    { listingStore: mem.store, now: () => new Date('2026-12-04T10:00:00Z') },
  );
  app = t.app;
  close = t.close;
  analystToken = await signUserToken(ANALYST);
  viewerToken = await signUserToken(VIEWER);
  outsiderToken = await signUserToken(OUTSIDER);
});

afterAll(async () => {
  await close();
});

describe('POST /api/v1/listings/analyze', () => {
  let firstId = '';

  it('analyzes a listing for a dashboard user (heuristic detector without API key)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: auth(analystToken), payload: LISTING });
    expect(res.statusCode).toBe(200);
    const body = res.json<ListingDetail>();
    firstId = body.id;

    expect(body).toMatchObject({ externalId: 'SKU-001', currency: 'EUR', status: 'completed' });
    expect(body.analysis).toMatchObject({ mode: 'auto', detector: 'heuristic', fallbackReason: 'no_api_key', llmCallId: null });

    // Thành phần sợi
    expect(body.fibers.components.map((c) => [c.fiber, c.sharePct, c.isRecycled])).toEqual([
      ['polyester', 20, true],
      ['polyester', 80, false],
    ]);
    expect(body.fibers.warnings).toEqual([]);

    // Claim: đủ loại, span cắt đúng văn bản nguồn
    const types = new Set(body.claims.map((c) => c.type));
    expect(types).toEqual(new Set(['C1_generic', 'C2_material', 'C3_certification']));
    const title = body.claims.find((c) => c.source === 'title')!;
    expect(title).toMatchObject({ text: 'Recycled Polyester', targetFiber: 'polyester', claimedSharePct: 100, shareImplied: true });
    for (const c of body.claims) {
      const src =
        c.source === 'title'
          ? body.title
          : c.source === 'description'
            ? body.description
            : c.source === 'bullet'
              ? body.bullets[c.sourceIndex!]!
              : body.badges[c.sourceIndex!]!;
      expect(src.slice(c.spanStart, c.spanEnd)).toBe(c.text);
      expect(c.finalVerdict).toBeNull();
    }

    // Chứng nhận: 1 khai báo + "GOTS certified" phát hiện trong mô tả (không trùng nhãn khai báo)
    expect(body.certifications.map((c) => [c.rawLabel, c.claimId === null])).toEqual([
      ['Eco Certified', true],
      ['GOTS certified', false],
    ]);

    // Audit + không gọi LLM
    expect(mem.audits.at(-1)).toMatchObject({
      action: 'listing.analyze',
      entityId: body.id,
      tenantId: TENANT,
      actorUserId: ANALYST,
      actorApiKeyId: null,
    });
    expect(mem.llmCalls).toHaveLength(0);
  });

  it('re-analyzes in place when the externalId already exists', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/analyze',
      headers: auth(analystToken),
      payload: { ...LISTING, composition: '100% recycled polyester' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<ListingDetail>().id).toBe(firstId);
    expect(mem.audits.at(-1)).toMatchObject({ action: 'listing.analyze_update', entityId: firstId });
  });

  it('rejects invalid input with VALIDATION_ERROR', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/analyze',
      headers: auth(analystToken),
      payload: { ...LISTING, title: '', price: -1 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('forbids viewers and read-only API keys', async () => {
    const viewer = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: auth(viewerToken), payload: LISTING });
    expect(viewer.statusCode).toBe(403);
    const readKey = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: { 'x-api-key': READ_KEY }, payload: LISTING });
    expect(readKey.statusCode).toBe(403);
    const anon = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', payload: LISTING });
    expect(anon.statusCode).toBe(401);
  });

  it('accepts API keys, charges one quota unit per listing and audits the key', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/analyze',
      headers: { 'x-api-key': WRITE_KEY },
      payload: { ...LISTING, externalId: 'SKU-API-1' },
    });
    expect(res.statusCode).toBe(200);
    expect(mem.quotaUsed[WRITE_KEY_ID]).toBe(1);
    expect(mem.audits.at(-1)).toMatchObject({ action: 'listing.analyze', actorApiKeyId: WRITE_KEY_ID, actorUserId: null });
  });

  it('returns 429 QUOTA_EXCEEDED when the monthly quota is used up', async () => {
    const ok = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: { 'x-api-key': LIMITED_KEY }, payload: { ...LISTING, externalId: 'Q1' } });
    expect(ok.statusCode).toBe(200);
    const over = await app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: { 'x-api-key': LIMITED_KEY }, payload: { ...LISTING, externalId: 'Q2' } });
    expect(over.statusCode).toBe(429);
    expect(over.json().error.code).toBe('QUOTA_EXCEEDED');
  });
});

describe('GET /api/v1/listings[/:id] and re-analysis', () => {
  it('lists and reads listings within the tenant only', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/v1/listings?limit=10', headers: { 'x-api-key': READ_KEY } });
    expect(list.statusCode).toBe(200);
    const body = list.json<ListingListResponse>();
    expect(body.total).toBeGreaterThanOrEqual(2);
    const first = body.items.find((i) => i.externalId === 'SKU-001')!;
    expect(first.claimTypes).toContain('C2_material');

    const filtered = await app.inject({ method: 'GET', url: '/api/v1/listings?claimType=C4_climate', headers: auth(viewerToken) });
    expect(filtered.json<ListingListResponse>().total).toBe(0);

    const own = await app.inject({ method: 'GET', url: `/api/v1/listings/${first.id}`, headers: auth(viewerToken) });
    expect(own.statusCode).toBe(200);
    const other = await app.inject({ method: 'GET', url: `/api/v1/listings/${first.id}`, headers: auth(outsiderToken) });
    expect(other.statusCode).toBe(404);
    const bad = await app.inject({ method: 'GET', url: '/api/v1/listings/not-a-uuid', headers: auth(viewerToken) });
    expect(bad.statusCode).toBe(400);
  });

  it('re-analyzes a stored listing and 404s for unknown ids', async () => {
    const list = (await app.inject({ method: 'GET', url: '/api/v1/listings', headers: auth(analystToken) })).json<ListingListResponse>();
    const id = list.items[0]!.id;
    const res = await app.inject({ method: 'POST', url: `/api/v1/listings/${id}/analyze`, headers: auth(analystToken) });
    expect(res.statusCode).toBe(200);
    expect(res.json<ListingDetail>().id).toBe(id);
    expect(mem.audits.at(-1)).toMatchObject({ action: 'listing.reanalyze', entityId: id });

    const missing = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/99999999-9999-4999-8999-999999999999/analyze',
      headers: auth(analystToken),
    });
    expect(missing.statusCode).toBe(404);
  });
});

describe('LLM detector through the endpoint', () => {
  it('logs the LLM call and links it to the analysis', async () => {
    const llmMem = memoryListingStore();
    const client = {
      messages: {
        create: async () =>
          ({
            id: 'msg_1',
            type: 'message',
            role: 'assistant',
            model: 'claude-opus-5-5',
            stop_reason: 'end_turn',
            stop_sequence: null,
            stop_details: null,
            content: [
              {
                type: 'text',
                citations: null,
                text: JSON.stringify({
                  claims: [
                    {
                      source: 'title',
                      source_index: null,
                      quote: 'Recycled Polyester',
                      type: 'C2_material',
                      specificity: 0.5,
                      target_fiber: 'polyester',
                      target_qualifier: 'recycled',
                      claimed_share_pct: 100,
                      share_implied: true,
                      confidence: 0.9,
                      rationale: 'Ngụ ý toàn bộ áo làm từ polyester tái chế.',
                    },
                  ],
                }),
              },
            ],
            usage: { input_tokens: 900, output_tokens: 150, cache_creation_input_tokens: null, cache_read_input_tokens: null },
          }) as unknown as Anthropic.Message,
      },
    };
    const env = testEnv({ CLAIM_DETECTOR: 'llm', ANTHROPIC_MODEL: 'claude-opus-5-5' });
    const t = await testApp(principals, { CLAIM_DETECTOR: 'llm' }, { listingStore: llmMem.store, claimDetector: createClaimDetector(env, client) });
    try {
      const res = await t.app.inject({ method: 'POST', url: '/api/v1/listings/analyze', headers: auth(analystToken), payload: LISTING });
      expect(res.statusCode).toBe(200);
      const body = res.json<ListingDetail>();
      expect(llmMem.llmCalls).toHaveLength(1);
      expect(llmMem.llmCalls[0]).toMatchObject({ tenantId: TENANT, purpose: 'claim_extraction', status: 'ok', inputTokens: 900 });
      expect(body.analysis).toMatchObject({ detector: 'llm', model: 'claude-opus-5-5', llmCallId: llmMem.llmCalls[0]!.id });
      expect(body.claims).toHaveLength(1);
      expect(body.claims[0]).toMatchObject({ detector: 'llm', rationale: 'Ngụ ý toàn bộ áo làm từ polyester tái chế.' });
    } finally {
      await t.close();
    }
  });
});

describe('Cloudinary uploads', () => {
  it('signs uploads into the tenant folder', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads/cloudinary-signature',
      headers: auth(analystToken),
      payload: { kind: 'certificate' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ cloudName: 'demo-cloud', apiKey: '123456', folder: `cnqt/${TENANT}/certificate`, timestamp: 1796378400 });
    expect(body.signature).toBe(signCloudinaryParams({ folder: body.folder, timestamp: body.timestamp }, 'shh'));
    // API key không được xin chữ ký (chỉ người dùng dashboard)
    const key = await app.inject({ method: 'POST', url: '/api/v1/uploads/cloudinary-signature', headers: { 'x-api-key': WRITE_KEY }, payload: { kind: 'product' } });
    expect(key.statusCode).toBe(403);
  });

  it('only attaches assets from the tenant folder on the configured cloud', async () => {
    const list = (await app.inject({ method: 'GET', url: '/api/v1/listings', headers: auth(analystToken) })).json<ListingListResponse>();
    const id = list.items[0]!.id;
    const publicId = `cnqt/${TENANT}/product/abc123`;
    const good = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${id}/assets`,
      headers: auth(analystToken),
      payload: { kind: 'product', publicId, secureUrl: `https://res.cloudinary.com/demo-cloud/image/upload/v1/${publicId}.jpg`, width: 800, height: 600 },
    });
    expect(good.statusCode).toBe(201);
    expect(good.json()).toMatchObject({ kind: 'product', width: 800 });

    const foreign = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${id}/assets`,
      headers: auth(analystToken),
      payload: { kind: 'product', publicId: `cnqt/${OTHER_TENANT}/product/x`, secureUrl: `https://res.cloudinary.com/demo-cloud/image/upload/v1/cnqt/${OTHER_TENANT}/product/x.jpg` },
    });
    expect(foreign.statusCode).toBe(400);
    const evil = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${id}/assets`,
      headers: auth(analystToken),
      payload: { kind: 'product', publicId, secureUrl: `https://evil.example.com/demo-cloud/image/upload/${publicId}.jpg` },
    });
    expect(evil.statusCode).toBe(400);
  });
});
