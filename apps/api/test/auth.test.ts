import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { ApiKeyRecord } from '../src/auth/types';
import { memoryStore, signUserToken, testApp } from './helpers';

const TENANT = '22222222-2222-4222-8222-222222222222';
const USER_ADMIN = '33333333-3333-4333-8333-333333333333';
const USER_VIEWER = '44444444-4444-4444-8444-444444444444';
const USER_NEW = '55555555-5555-4555-8555-555555555555';

const VALID_KEY = 'cnqt_test_ABCDEFGH_' + 'a'.repeat(32);
const REVOKED_KEY = 'cnqt_test_REVOKED1_' + 'b'.repeat(32);
const READONLY_KEY = 'cnqt_test_READONLY_' + 'c'.repeat(32);

const keyRec = (over: Partial<ApiKeyRecord>): ApiKeyRecord => ({
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: TENANT,
  prefix: 'cnqt_test_ABCDEFGH',
  scopes: ['listings:write', 'listings:read', 'jobs:read'],
  rateLimitPerMin: 2,
  monthlyQuota: null,
  usedInPeriod: 0,
  periodStart: '2026-12-01',
  expiresAt: null,
  revokedAt: null,
  ...over,
});

let app: FastifyInstance;
let usage: { tenantId: string; apiKeyId: string | null }[];
let close: () => Promise<unknown>;

beforeAll(async () => {
  const store = memoryStore(
    {
      [USER_ADMIN]: { tenantId: TENANT, role: 'admin', isPlatformAdmin: false },
      [USER_VIEWER]: { tenantId: TENANT, role: 'viewer', isPlatformAdmin: false },
    },
    {
      [VALID_KEY]: keyRec({}),
      [REVOKED_KEY]: keyRec({ id: '66666666-6666-4666-8666-666666666666', revokedAt: new Date('2026-01-01') }),
      [READONLY_KEY]: keyRec({ id: '77777777-7777-4777-8777-777777777777', scopes: ['listings:read'], rateLimitPerMin: 100 }),
    },
  );
  ({ app, usage, close } = await testApp(store));
});

afterAll(async () => {
  await close();
});

describe('xác thực bằng API key', () => {
  it('key hợp lệ qua header x-api-key', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { 'x-api-key': VALID_KEY } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ kind: 'apiKey', tenantId: TENANT, apiKeyPrefix: 'cnqt_test_ABCDEFGH' });
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('key hợp lệ qua Authorization: Bearer', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { authorization: `Bearer ${READONLY_KEY}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json().scopes).toEqual(['listings:read']);
  });

  it('key bị thu hồi hoặc sai định dạng → 401', async () => {
    const r1 = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { 'x-api-key': REVOKED_KEY } });
    expect(r1.statusCode).toBe(401);
    const r2 = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { 'x-api-key': 'not-a-key' } });
    expect(r2.statusCode).toBe(401);
    expect(r2.json().error.code).toBe('UNAUTHORIZED');
  });

  it('API key không dùng được cho endpoint quản trị dashboard → 403', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/api-keys', headers: { 'x-api-key': VALID_KEY } });
    expect(res.statusCode).toBe(403);
  });

  it('giới hạn tần suất theo từng key (rateLimitPerMin = 2)', async () => {
    // key VALID đã dùng 1 lần ở test đầu; lần này vượt ngưỡng ở request thứ 2
    const codes: number[] = [];
    for (let i = 0; i < 3; i++) {
      codes.push((await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { 'x-api-key': VALID_KEY } })).statusCode);
    }
    expect(codes).toContain(429);
  });

  it('ghi số liệu sử dụng gắn đúng tenant và key', () => {
    expect(usage.some((u) => u.tenantId === TENANT && u.apiKeyId !== null)).toBe(true);
  });
});

describe('xác thực bằng phiên Supabase (JWT)', () => {
  it('không có thông tin xác thực → 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/whoami' });
    expect(res.statusCode).toBe(401);
  });

  it('token hết hạn → 401', async () => {
    const token = await signUserToken(USER_ADMIN, undefined, { expired: true });
    const res = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(401);
  });

  it('token hợp lệ của thành viên tenant', async () => {
    const token = await signUserToken(USER_ADMIN);
    const res = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ kind: 'user', tenantId: TENANT, role: 'admin' });
  });

  it('người dùng chưa có tenant → 403 TENANT_REQUIRED', async () => {
    const token = await signUserToken(USER_NEW);
    const res = await app.inject({ method: 'GET', url: '/api/v1/whoami', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('TENANT_REQUIRED');
  });

  it('vai trò viewer không được quản lý API key → 403', async () => {
    const token = await signUserToken(USER_VIEWER);
    const res = await app.inject({ method: 'GET', url: '/api/v1/api-keys', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('kiểm tra đầu vào bằng zod → 400 VALIDATION_ERROR (trước khi chạm DB)', async () => {
    const token = await signUserToken(USER_ADMIN);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/api-keys',
      headers: { authorization: `Bearer ${token}` },
      payload: { name: '', scopes: ['admin:all'] },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('chặn tham gia tenant demo khi ALLOW_DEMO_JOIN tắt', async () => {
    const token = await signUserToken(USER_NEW);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/onboarding/join-demo',
      headers: { authorization: `Bearer ${token}` },
      payload: { type: 'brand' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('route công khai', () => {
  it('OpenAPI JSON có các endpoint chính', async () => {
    const res = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(res.statusCode).toBe(200);
    const paths = Object.keys(res.json().paths);
    expect(paths).toEqual(expect.arrayContaining(['/api/v1/api-keys', '/api/v1/whoami', '/api/v1/webhooks', '/api/v1/me']));
  });

  it('route /api không tồn tại: chưa xác thực → 401 (không lộ route), đã xác thực → 404', async () => {
    const anon = await app.inject({ method: 'GET', url: '/api/v1/does-not-exist' });
    expect(anon.statusCode).toBe(401);
    const token = await signUserToken(USER_ADMIN);
    const res = await app.inject({ method: 'GET', url: '/api/v1/does-not-exist', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });
});
