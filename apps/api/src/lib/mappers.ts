import type { ApiKey, ApiScope, Tenant, Webhook, WebhookEvent } from '@cnqt/shared';
import type { ApiKeyRow, TenantRow, WebhookRow } from '../db/types';

const iso = (d: Date | string | null): string | null =>
  d === null ? null : d instanceof Date ? d.toISOString() : new Date(d).toISOString();
const isoReq = (d: Date | string): string => iso(d)!;
const dateOnly = (d: Date | string): string => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

export function toTenantDto(t: TenantRow): Tenant {
  return {
    id: t.id,
    name: t.name,
    type: t.type,
    plan: t.plan,
    settings: (typeof t.settings === 'string' ? JSON.parse(t.settings) : t.settings) as Tenant['settings'],
    createdAt: isoReq(t.created_at),
  };
}

/** KHÔNG bao giờ trả key_hash ra ngoài. */
export function toApiKeyDto(k: ApiKeyRow): ApiKey {
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    scopes: k.scopes as ApiScope[],
    rateLimitPerMin: k.rate_limit_per_min,
    monthlyQuota: k.monthly_quota,
    usedInPeriod: k.used_in_period,
    periodStart: dateOnly(k.period_start),
    expiresAt: iso(k.expires_at),
    lastUsedAt: iso(k.last_used_at),
    revokedAt: iso(k.revoked_at),
    rotatedFrom: k.rotated_from,
    createdAt: isoReq(k.created_at),
  };
}

/** KHÔNG bao giờ trả secret_enc ra ngoài. */
export function toWebhookDto(w: WebhookRow): Webhook {
  return {
    id: w.id,
    url: w.url,
    events: w.events as WebhookEvent[],
    active: w.active,
    createdAt: isoReq(w.created_at),
  };
}
