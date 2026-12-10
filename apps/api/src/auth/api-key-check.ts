import { API_SCOPES, type ApiScope } from '@cnqt/shared';
import { Errors } from '../lib/errors';
import type { ApiKeyPrincipal, ApiKeyRecord } from './types';

/** Ngày đầu tháng (UTC) dạng YYYY-MM-DD. */
export function monthStartUtc(now: Date): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

/** Số lượt đã dùng trong kỳ hiện tại (tự quay về 0 khi sang tháng mới). */
export function effectiveUsage(rec: Pick<ApiKeyRecord, 'usedInPeriod' | 'periodStart'>, now: Date): number {
  return rec.periodStart.slice(0, 10) < monthStartUtc(now) ? 0 : rec.usedInPeriod;
}

/**
 * Kiểm tra một API key đã tra được: còn hiệu lực, chưa hết hạn, còn hạn mức, đủ scope.
 * Hàm thuần - tách khỏi DB để kiểm thử.
 */
export function checkApiKeyRecord(
  rec: ApiKeyRecord | null,
  now: Date,
  requiredScopes: readonly ApiScope[] = [],
): ApiKeyPrincipal {
  if (!rec || rec.revokedAt) throw Errors.unauthorized('API key không hợp lệ hoặc đã bị thu hồi');
  if (rec.expiresAt && rec.expiresAt.getTime() <= now.getTime()) {
    throw Errors.unauthorized('API key đã hết hạn');
  }
  if (rec.monthlyQuota !== null && effectiveUsage(rec, now) >= rec.monthlyQuota) {
    throw Errors.quotaExceeded();
  }
  const scopes = rec.scopes.filter((s): s is ApiScope => (API_SCOPES as readonly string[]).includes(s));
  const missing = requiredScopes.filter((s) => !scopes.includes(s));
  if (missing.length > 0) throw Errors.forbidden(`API key thiếu scope: ${missing.join(', ')}`);

  return {
    kind: 'apiKey',
    apiKeyId: rec.id,
    tenantId: rec.tenantId,
    prefix: rec.prefix,
    scopes,
    rateLimitPerMin: rec.rateLimitPerMin,
  };
}
