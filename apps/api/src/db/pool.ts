import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Env } from '../config/env';
import type { DB } from './types';

// date (không có giờ) giữ nguyên chuỗi 'YYYY-MM-DD' để tránh lệch múi giờ
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
// bigint (id identity, count) → number khi an toàn
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => {
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : v;
});

export interface Database {
  db: Kysely<DB>;
  pool: pg.Pool;
  close(): Promise<void>;
}

export function createDatabase(env: Pick<Env, 'DATABASE_URL' | 'DATABASE_SSL' | 'DATABASE_POOL_MAX'>): Database {
  const pool = new pg.Pool({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    // Supabase dùng chứng chỉ do CA của Supabase cấp; với kết nối pooler mặc định có thể cần tắt verify.
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    application_name: 'cnqt-api',
  });
  const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  return {
    db,
    pool,
    async close() {
      await db.destroy();
    },
  };
}
