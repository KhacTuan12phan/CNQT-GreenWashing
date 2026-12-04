import { sql, type Kysely } from 'kysely';
import type { MemberRole } from '@cnqt/shared';
import type { DB } from '../db/types';
import type { PrincipalStore } from './types';

/** PrincipalStore đọc DB với quyền hệ thống (chưa biết tenant tại thời điểm xác thực). */
export function createDbPrincipalStore(db: Kysely<DB>): PrincipalStore {
  return {
    async findUser(userId) {
      const row = await db
        .selectFrom('users')
        .select(['tenant_id', 'role', 'is_platform_admin'])
        .where('id', '=', userId)
        .executeTakeFirst();
      return row
        ? { tenantId: row.tenant_id, role: row.role as MemberRole, isPlatformAdmin: row.is_platform_admin }
        : null;
    },

    async findApiKeyByHash(hash) {
      const row = await db
        .selectFrom('api_keys')
        .select([
          'id',
          'tenant_id',
          'prefix',
          'scopes',
          'rate_limit_per_min',
          'monthly_quota',
          'used_in_period',
          'period_start',
          'expires_at',
          'revoked_at',
        ])
        .where('key_hash', '=', hash)
        .executeTakeFirst();
      if (!row) return null;
      return {
        id: row.id,
        tenantId: row.tenant_id,
        prefix: row.prefix,
        scopes: row.scopes,
        rateLimitPerMin: row.rate_limit_per_min,
        monthlyQuota: row.monthly_quota,
        usedInPeriod: row.used_in_period,
        periodStart: String(row.period_start),
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
      };
    },

    async touchApiKey(id) {
      // Giảm ghi: chỉ cập nhật nếu lần dùng trước đã quá 1 phút
      await db
        .updateTable('api_keys')
        .set({ last_used_at: sql`now()` })
        .where('id', '=', id)
        .where((eb) =>
          eb.or([eb('last_used_at', 'is', null), eb('last_used_at', '<', sql<Date>`now() - interval '1 minute'`)]),
        )
        .execute();
    },
  };
}
