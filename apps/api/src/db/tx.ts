import { sql, type Kysely, type Transaction } from 'kysely';
import type { DB } from './types';

export type Trx = Transaction<DB>;

export interface TenantContext {
  tenantId: string;
  userId?: string | null;
}

/**
 * Chạy fn trong một transaction đã hạ quyền xuống role `app_api` và gắn tenant hiện hành.
 * RLS ở DB sẽ chặn mọi truy cập ra ngoài tenant kể cả khi code phía trên có lỗi.
 */
export async function withTenant<T>(db: Kysely<DB>, ctx: TenantContext, fn: (trx: Trx) => Promise<T>): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`set local role app_api`.execute(trx);
    await sql`select set_config('app.tenant_id', ${ctx.tenantId}, true), set_config('app.user_id', ${
      ctx.userId ?? ''
    }, true)`.execute(trx);
    return fn(trx);
  });
}

/**
 * Transaction với quyền hệ thống (chủ bảng, không bị RLS). Chỉ dùng cho các luồng đã được kiểm soát ở tầng API:
 * onboarding, tra API key theo hash, mời thành viên, ghi số liệu sử dụng, seed.
 */
export async function withSystem<T>(db: Kysely<DB>, fn: (trx: Trx) => Promise<T>): Promise<T> {
  return db.transaction().execute(fn);
}
