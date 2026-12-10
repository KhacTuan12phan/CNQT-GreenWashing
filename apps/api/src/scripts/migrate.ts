/**
 * Áp các file supabase/migrations/*.sql theo thứ tự tên, mỗi file một transaction.
 * Theo dõi phiên bản đã áp trong app.schema_migrations. Tương thích với cấu trúc thư mục của Supabase CLI,
 * nhưng KHÔNG dùng chung bảng theo dõi với `supabase db push` - chỉ chọn một trong hai cách.
 *
 * Dùng: pnpm db:migrate           (áp các file chưa áp)
 *       pnpm db:migrate --status  (chỉ liệt kê)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { scriptClient, supabaseDir } from './_db';

async function main() {
  const statusOnly = process.argv.includes('--status');
  const dir = path.join(supabaseDir(), 'migrations');
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = scriptClient();
  await client.connect();
  try {
    await client.query(`
      create schema if not exists app;
      create table if not exists app.schema_migrations (
        version     text primary key,
        checksum    text not null,
        applied_at  timestamptz not null default now()
      );`);
    const applied = new Map(
      (await client.query<{ version: string; checksum: string }>('select version, checksum from app.schema_migrations'))
        .rows.map((r) => [r.version, r.checksum]),
    );

    for (const file of files) {
      const sqlText = fs.readFileSync(path.join(dir, file), 'utf8');
      const checksum = createHash('sha256').update(sqlText).digest('hex');
      const prev = applied.get(file);
      if (prev) {
        if (prev !== checksum) console.warn(`⚠  ${file} đã áp nhưng nội dung đã thay đổi (checksum khác). Hãy tạo migration mới.`);
        else console.log(`✓  ${file}`);
        continue;
      }
      if (statusOnly) {
        console.log(`…  ${file} (chưa áp)`);
        continue;
      }
      process.stdout.write(`→  ${file} … `);
      await client.query('begin');
      try {
        await client.query(sqlText);
        await client.query('insert into app.schema_migrations (version, checksum) values ($1, $2)', [file, checksum]);
        await client.query('commit');
        console.log('ok');
      } catch (err) {
        await client.query('rollback');
        console.log('LỖI');
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
