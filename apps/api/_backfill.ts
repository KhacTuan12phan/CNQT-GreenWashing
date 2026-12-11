// Tạm thời: thêm bản dịch cho dữ liệu cũ rồi phân tích + thẩm định lại (heuristic, không gọi LLM).
import { detectClaimsHeuristic, HEURISTIC_DETECTOR_VERSION } from '@cnqt/shared';
import { createDatabase } from './src/db/pool';
import type { ClaimDetector } from './src/modules/claims/detector';
import { DEFAULT_MODEL } from './src/modules/llm/structured';
import { analyzeListing } from './src/modules/listings/service';
import { createPgListingStore } from './src/modules/listings/store';
import { createHttpEmbedder } from './src/modules/verification/embedder';
import { createLegalJudgeWith } from './src/modules/verification/legal-judge';
import { createListingVerifier } from './src/modules/verification/service';
import { createPgVerificationStore } from './src/modules/verification/store';
import { generateDemoListings } from './src/scripts/seed-data/listings';

const PUFFER_VI = {
  title: 'Áo phao polyester tái chế – Bộ sưu tập Eco',
  description:
    'Giữ ấm và bảo vệ hành tinh. Áo phao làm từ vật liệu tái chế và có thể tái chế hoàn toàn khi hết vòng đời. Giao hàng trung hoà carbon.',
  bullets: ['Vải thân thiện môi trường', 'Lớp phủ chống thấm nhẹ', 'Giặt máy được'],
  badges: ['Eco Certified'],
};

const database = createDatabase({ DATABASE_URL: process.env.DATABASE_URL!, DATABASE_SSL: process.env.DATABASE_SSL !== 'false', DATABASE_POOL_MAX: 2 });
const detector: ClaimDetector = {
  mode: 'heuristic',
  detect: async (input) => ({
    claims: detectClaimsHeuristic(input),
    meta: { mode: 'heuristic', detector: 'heuristic', fallbackReason: null, parserVersion: HEURISTIC_DETECTOR_VERSION },
    llmCall: null,
  }),
};
const store = createPgListingStore(database.db);
const verifier = createListingVerifier({
  store: createPgVerificationStore(database.db, store),
  judge: createLegalJudgeWith(null, { model: DEFAULT_MODEL, effort: 'none' }, 'seed_heuristic'),
  embedder: createHttpEmbedder({ ML_SERVICE_URL: process.env.ML_SERVICE_URL ?? 'http://localhost:8000', ML_INTERNAL_TOKEN: process.env.ML_INTERNAL_TOKEN || undefined, ML_TIMEOUT_MS: 3000 }),
});

const demo = new Map(generateDemoListings().map((l) => [l.externalId, l]));
const rows = await database.db
  .selectFrom('listings')
  .select(['id', 'tenant_id', 'external_id', 'title', 'is_synthetic'])
  .where((eb) => eb.or([eb('is_synthetic', '=', true), eb('title', 'like', 'Recycled Polyester Puffer Jacket _ Eco Collection')]))
  .execute();
let n = 0;
for (const r of rows) {
  const ctx = { tenantId: r.tenant_id, userId: null };
  const input = await store.loadInput(ctx, r.id);
  if (!input) continue;
  const vi = r.is_synthetic ? demo.get(r.external_id ?? '')?.translations.vi : PUFFER_VI;
  if (!vi) continue;
  await analyzeListing({ store, detector, verifier }, ctx, { tenantId: r.tenant_id, requestId: 'backfill-language' }, { ...input, language: 'en', translations: { vi } }, { listingId: r.id });
  n++;
}
console.log(`đã thêm bản tiếng Việt và phân tích lại: ${n}/${rows.length} sản phẩm`);
await database.close();
