/**
 * Sinh embedding 384 chiều cho bộ quy tắc pháp lý (nhánh c, tìm kiếm pgvector) qua dịch vụ ML.
 * Mặc định chỉ xử lý rule chưa có embedding (seed xoá embedding khi nội dung rule đổi).
 *
 * Dùng: pnpm db:embed           (rule chưa có embedding)
 *       pnpm db:embed --all     (sinh lại toàn bộ, vd khi đổi model)
 * Cần dịch vụ ML đang chạy (services/ml, cài kèm extra [ml]) tại ML_SERVICE_URL.
 */
import { scriptClient } from './_db';
import { createHttpEmbedder } from '../modules/verification/embedder';
import { toVectorLiteral } from '../modules/verification/store';

const BATCH = 32;

async function main() {
  const all = process.argv.includes('--all');
  const embedder = createHttpEmbedder({
    ML_SERVICE_URL: process.env.ML_SERVICE_URL ?? 'http://localhost:8000',
    ML_INTERNAL_TOKEN: process.env.ML_INTERNAL_TOKEN || undefined,
    ML_TIMEOUT_MS: Number(process.env.ML_TIMEOUT_MS) || 120_000,
  });
  const client = scriptClient();
  await client.connect();
  try {
    const { rows } = await client.query<{ id: string; rule_code: string; title: string; body: string }>(
      `select id, rule_code, title, body from public.rules ${all ? '' : 'where embedding is null'} order by rule_code`,
    );
    if (rows.length === 0) {
      console.log('Mọi rule đã có embedding.');
      return;
    }
    let done = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH);
      // Văn bản nhúng giống văn bản BM25 dùng: tiêu đề + nội dung diễn giải
      const { embeddings, model } = await embedder.embed(batch.map((r) => `${r.title}. ${r.body}`));
      await client.query('begin');
      for (const [k, r] of batch.entries()) {
        await client.query('update public.rules set embedding = $2::extensions.vector, embedding_model = $3 where id = $1', [
          r.id,
          toVectorLiteral(embeddings[k]!),
          model,
        ]);
      }
      await client.query('commit');
      done += batch.length;
      console.log(`embedding: ${done}/${rows.length} (${model})`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
