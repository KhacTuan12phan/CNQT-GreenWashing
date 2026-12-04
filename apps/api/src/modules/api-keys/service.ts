import { sql, type Kysely } from 'kysely';
import type { DB } from '../../db/types';
import { Errors } from '../../lib/errors';

/**
 * Trừ hạn mức tháng của API key một cách nguyên tử (tự quay kỳ khi sang tháng mới).
 * Dùng từ G2 cho các endpoint xử lý sản phẩm: mỗi sản phẩm = 1 đơn vị.
 * Trả về số đã dùng trong kỳ sau khi trừ; ném QUOTA_EXCEEDED nếu không đủ.
 */
export async function consumeApiKeyQuota(db: Kysely<DB>, apiKeyId: string, units: number): Promise<number> {
  const res = await sql<{ used_in_period: number }>`
    update public.api_keys
       set used_in_period = case when period_start < date_trunc('month', now())::date
                                 then ${units} else used_in_period + ${units} end,
           period_start   = date_trunc('month', now())::date
     where id = ${apiKeyId}
       and revoked_at is null
       and (monthly_quota is null
            or (case when period_start < date_trunc('month', now())::date then 0 else used_in_period end)
               + ${units} <= monthly_quota)
    returning used_in_period`.execute(db);
  const row = res.rows[0];
  if (!row) throw Errors.quotaExceeded();
  return row.used_in_period;
}
