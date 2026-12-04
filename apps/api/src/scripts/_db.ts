import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/** Kết nối dùng cho script CLI (migrate/seed): chỉ cần DATABASE_URL. */
export function scriptClient(): pg.Client {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Thiếu DATABASE_URL (xem .env.example).');
    process.exit(1);
  }
  const ssl = (process.env.DATABASE_SSL ?? 'true') !== 'false';
  return new pg.Client({ connectionString: url, ssl: ssl ? { rejectUnauthorized: false } : undefined });
}

/** Thư mục supabase/ ở gốc repo (hoạt động cả khi chạy bằng tsx lẫn bản build). */
export function supabaseDir(): string {
  if (process.env.SUPABASE_DIR) return process.env.SUPABASE_DIR;
  const here = path.dirname(fileURLToPath(import.meta.url));
  // src/scripts → ../../../../supabase ; dist → ../../../supabase
  const candidates = [path.resolve(here, '../../../../supabase'), path.resolve(here, '../../../supabase')];
  const found = candidates.find((c) => fs.existsSync(path.join(c, 'migrations')));
  if (!found) throw new Error('Không tìm thấy thư mục supabase/ — đặt SUPABASE_DIR');
  return found;
}
