import { describe, expect, it } from 'vitest';
import { checkApiKeyRecord, effectiveUsage, monthStartUtc } from '../src/auth/api-key-check';
import type { ApiKeyRecord } from '../src/auth/types';
import { AppError } from '../src/lib/errors';

const NOW = new Date('2026-12-04T10:00:00Z');

const base: ApiKeyRecord = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  prefix: 'cnqt_test_abcdefgh',
  scopes: ['listings:write', 'listings:read'],
  rateLimitPerMin: 60,
  monthlyQuota: 100,
  usedInPeriod: 10,
  periodStart: '2026-12-01',
  expiresAt: null,
  revokedAt: null,
};

function errCode(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : 'OTHER';
  }
  return undefined;
}

describe('checkApiKeyRecord', () => {
  it('key hợp lệ trả principal đúng tenant', () => {
    const p = checkApiKeyRecord(base, NOW, ['listings:write']);
    expect(p).toMatchObject({ kind: 'apiKey', tenantId: base.tenantId, rateLimitPerMin: 60 });
  });

  it('key không tồn tại / bị thu hồi / hết hạn → UNAUTHORIZED', () => {
    expect(errCode(() => checkApiKeyRecord(null, NOW))).toBe('UNAUTHORIZED');
    expect(errCode(() => checkApiKeyRecord({ ...base, revokedAt: new Date('2026-11-01') }, NOW))).toBe('UNAUTHORIZED');
    expect(errCode(() => checkApiKeyRecord({ ...base, expiresAt: new Date('2026-12-04T09:59:59Z') }, NOW))).toBe(
      'UNAUTHORIZED',
    );
  });

  it('thiếu scope → FORBIDDEN', () => {
    expect(errCode(() => checkApiKeyRecord(base, NOW, ['jobs:read']))).toBe('FORBIDDEN');
  });

  it('hết hạn mức tháng → QUOTA_EXCEEDED, nhưng kỳ cũ thì được reset', () => {
    expect(errCode(() => checkApiKeyRecord({ ...base, usedInPeriod: 100 }, NOW))).toBe('QUOTA_EXCEEDED');
    expect(errCode(() => checkApiKeyRecord({ ...base, usedInPeriod: 100, periodStart: '2026-11-01' }, NOW))).toBeUndefined();
  });

  it('hạn mức null = không giới hạn', () => {
    expect(errCode(() => checkApiKeyRecord({ ...base, monthlyQuota: null, usedInPeriod: 10 ** 9 }, NOW))).toBeUndefined();
  });

  it('bỏ qua scope lạ lưu trong DB', () => {
    const p = checkApiKeyRecord({ ...base, scopes: ['listings:read', 'admin:all'] }, NOW);
    expect(p.scopes).toEqual(['listings:read']);
  });
});

describe('kỳ hạn mức', () => {
  it('monthStartUtc theo UTC', () => {
    expect(monthStartUtc(new Date('2026-01-31T23:30:00Z'))).toBe('2026-01-01');
    expect(monthStartUtc(new Date('2026-12-01T00:00:00Z'))).toBe('2026-12-01');
  });
  it('effectiveUsage về 0 khi sang tháng', () => {
    expect(effectiveUsage({ usedInPeriod: 5, periodStart: '2026-11-01' }, NOW)).toBe(0);
    expect(effectiveUsage({ usedInPeriod: 5, periodStart: '2026-12-01' }, NOW)).toBe(5);
  });
});
