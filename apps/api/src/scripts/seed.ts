/**
 * Nạp dữ liệu mẫu (idempotent - chạy lại an toàn):
 *  - bộ quy tắc pháp lý (bản diễn giải), danh mục hệ thống chứng nhận, hồ sơ chứng nhận DEMO
 *  - 3 tenant demo (marketplace/brand/regulator), người bán, ~50 sản phẩm tổng hợp
 * Không tạo người dùng: người dùng đăng nhập bằng magic link rồi tự tạo tenant hoặc tham gia tenant demo.
 * Embedding của rules để trống (sinh bằng `pnpm db:embed`, cần dịch vụ ML).
 * Cuối cùng chạy phân tích G2 (parser sợi + bộ phát hiện HEURISTIC, không gọi LLM) và thẩm định G3 ba nhánh
 * (giám khảo pháp lý dùng bộ luật dự phòng, không gọi LLM) cho các sản phẩm demo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { scriptClient, supabaseDir } from './_db';
import { generateDemoListings } from './seed-data/listings';
import { detectClaimsHeuristic, HEURISTIC_DETECTOR_VERSION } from '@cnqt/shared';
import { createDatabase } from '../db/pool';
import type { ClaimDetector } from '../modules/claims/detector';
import { analyzeListing } from '../modules/listings/service';
import { createPgListingStore } from '../modules/listings/store';
import { DEFAULT_MODEL } from '../modules/llm/structured';
import { createHttpEmbedder } from '../modules/verification/embedder';
import { createLegalJudgeWith } from '../modules/verification/legal-judge';
import { createListingVerifier } from '../modules/verification/service';
import { createPgVerificationStore } from '../modules/verification/store';

interface RulesFile {
  sources: Record<string, string>;
  rules: Array<{
    rule_code: string;
    source: string;
    jurisdiction: string;
    effective_from?: string;
    article_ref: string;
    title: string;
    body: string;
    claim_types: string[];
  }>;
}
interface SchemesFile {
  schemes: Array<{
    code: string;
    name: string;
    aliases: string[];
    covers: string[];
    owner_org?: string;
    registry_url?: string;
    notes?: string;
  }>;
}
interface TenantsFile {
  tenants: Array<{ key: string; id: string; name: string; type: string; settings: Record<string, unknown> }>;
  sellers: Array<{ tenant: string; external_id: string; name: string; annual_turnover: number | null; currency: string }>;
  certifications: Array<{
    scheme: string;
    license_no: string;
    holder_name: string;
    scope: string;
    status: string;
    valid_from: string;
    valid_to: string;
  }>;
}

const readJson = <T>(file: string): T =>
  JSON.parse(fs.readFileSync(path.join(supabaseDir(), 'seed', 'data', file), 'utf8')) as T;

async function main() {
  const rulesFile = readJson<RulesFile>('rules.json');
  const schemesFile = readJson<SchemesFile>('certification_schemes.json');
  const tenantsFile = readJson<TenantsFile>('tenants.json');

  const client = scriptClient();
  await client.connect();
  await client.query('begin');
  try {
    // 1) Rules - cập nhật nội dung, giữ nguyên embedding nếu body không đổi
    for (const r of rulesFile.rules) {
      await client.query(
        `insert into public.rules (rule_code, source, jurisdiction, article_ref, title, body, is_paraphrase,
                                   claim_types, source_url, effective_from)
         values ($1, $2, $3, $4, $5, $6, true, $7::claim_type[], $8, $9)
         on conflict (rule_code) do update set
           source = excluded.source, jurisdiction = excluded.jurisdiction, article_ref = excluded.article_ref,
           title = excluded.title, claim_types = excluded.claim_types, source_url = excluded.source_url,
           effective_from = excluded.effective_from,
           embedding = case when public.rules.body = excluded.body then public.rules.embedding end,
           version = public.rules.version + case when public.rules.body = excluded.body then 0 else 1 end,
           body = excluded.body`,
        [
          r.rule_code,
          r.source,
          r.jurisdiction,
          r.article_ref,
          r.title,
          r.body,
          r.claim_types,
          rulesFile.sources[r.source] ?? null,
          r.effective_from ?? null,
        ],
      );
    }
    console.log(`rules: ${rulesFile.rules.length}`);

    // 2) Hệ thống chứng nhận
    const schemeIds = new Map<string, string>();
    for (const s of schemesFile.schemes) {
      const res = await client.query<{ id: string }>(
        `insert into public.certification_schemes (code, name, aliases, covers, owner_org, registry_url, notes)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (code) do update set name = excluded.name, aliases = excluded.aliases, covers = excluded.covers,
           owner_org = excluded.owner_org, registry_url = excluded.registry_url, notes = excluded.notes
         returning id`,
        [s.code, s.name, s.aliases, s.covers, s.owner_org ?? null, s.registry_url ?? null, s.notes ?? null],
      );
      schemeIds.set(s.code, res.rows[0]!.id);
    }
    console.log(`certification_schemes: ${schemeIds.size}`);

    // 3) Hồ sơ chứng nhận DEMO (sổ đăng ký chung, tenant_id null)
    for (const c of tenantsFile.certifications) {
      const schemeId = schemeIds.get(c.scheme);
      if (!schemeId) throw new Error(`Không có scheme ${c.scheme}`);
      const upd = await client.query(
        `update public.certifications set holder_name = $3, scope = $4, status = $5, valid_from = $6, valid_to = $7, is_demo = true
          where scheme_id = $1 and upper(license_no) = upper($2) and tenant_id is null`,
        [schemeId, c.license_no, c.holder_name, c.scope, c.status, c.valid_from, c.valid_to],
      );
      if (upd.rowCount === 0) {
        await client.query(
          `insert into public.certifications (scheme_id, license_no, holder_name, scope, status, valid_from, valid_to, is_demo)
           values ($1, $2, $3, $4, $5, $6, $7, true)`,
          [schemeId, c.license_no, c.holder_name, c.scope, c.status, c.valid_from, c.valid_to],
        );
      }
    }
    console.log(`certifications: ${tenantsFile.certifications.length}`);

    // 4) Tenant demo
    const tenantIds = new Map<string, string>();
    for (const t of tenantsFile.tenants) {
      await client.query(
        `insert into public.tenants (id, name, type, settings) values ($1, $2, $3, $4)
         on conflict (id) do update set name = excluded.name, type = excluded.type, settings = excluded.settings`,
        [t.id, t.name, t.type, JSON.stringify(t.settings)],
      );
      tenantIds.set(t.key, t.id);
    }

    // 5) Người bán
    const sellerIds = new Map<string, string>();
    for (const s of tenantsFile.sellers) {
      const tenantId = tenantIds.get(s.tenant)!;
      const res = await client.query<{ id: string }>(
        `insert into public.sellers (tenant_id, external_id, name, annual_turnover, currency)
         values ($1, $2, $3, $4, $5)
         on conflict (tenant_id, external_id) do update set name = excluded.name,
           annual_turnover = excluded.annual_turnover, currency = excluded.currency
         returning id`,
        [tenantId, s.external_id, s.name, s.annual_turnover, s.currency],
      );
      sellerIds.set(`${s.tenant}:${s.external_id}`, res.rows[0]!.id);
    }
    console.log(`tenants: ${tenantIds.size}, sellers: ${sellerIds.size}`);

    // 6) Sản phẩm tổng hợp + chứng nhận khai báo
    const listings = generateDemoListings();
    for (const l of listings) {
      const tenantId = tenantIds.get(l.tenantKey)!;
      const sellerId = sellerIds.get(`${l.tenantKey}:${l.sellerExternalId}`) ?? null;
      const inputHash = createHash('sha256')
        .update(JSON.stringify([l.title, l.description, l.bullets, l.badges, l.translations, l.composition, l.certifications]))
        .digest();
      const res = await client.query<{ id: string }>(
        `insert into public.listings (tenant_id, seller_id, external_id, title, description, bullets, badges,
                                      composition_raw, price, currency, brand, category, review_count, est_revenue,
                                      status, input_hash, is_synthetic, language, translations)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'queued', $15, true, 'en', $16)
         on conflict (tenant_id, external_id) do update set
           seller_id = excluded.seller_id, title = excluded.title, description = excluded.description,
           bullets = excluded.bullets, badges = excluded.badges, composition_raw = excluded.composition_raw,
           price = excluded.price, currency = excluded.currency, brand = excluded.brand, category = excluded.category,
           review_count = excluded.review_count, est_revenue = excluded.est_revenue, input_hash = excluded.input_hash,
           language = excluded.language, translations = excluded.translations
         returning id`,
        [
          tenantId,
          sellerId,
          l.externalId,
          l.title,
          l.description,
          l.bullets,
          l.badges,
          l.composition,
          l.price,
          l.currency,
          l.brand,
          l.category,
          l.reviewCount,
          l.estRevenue,
          inputHash,
          JSON.stringify(l.translations),
        ],
      );
      const listingId = res.rows[0]!.id;
      await client.query('delete from public.listing_certifications where listing_id = $1', [listingId]);
      for (const c of l.certifications) {
        await client.query(
          `insert into public.listing_certifications (tenant_id, listing_id, raw_label, license_no_raw)
           values ($1, $2, $3, $4)`,
          [tenantId, listingId, c.label, c.licenseNo ?? null],
        );
      }
    }
    console.log(`listings: ${listings.length} (is_synthetic = true)`);

    await client.query('commit');
    await analyzeDemoListings();
    console.log('Seed xong.');
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    await client.end();
  }
}

/** Phân tích G2 + thẩm định G3 cho sản phẩm demo, tất định và không tốn chi phí LLM. */
async function analyzeDemoListings() {
  const database = createDatabase({
    DATABASE_URL: process.env.DATABASE_URL!,
    DATABASE_SSL: (process.env.DATABASE_SSL ?? 'true') !== 'false',
    DATABASE_POOL_MAX: 2,
  });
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
    // Dùng tìm kiếm vector nếu dịch vụ ML đang chạy và rule đã có embedding; không thì chỉ BM25
    embedder: createHttpEmbedder({
      ML_SERVICE_URL: process.env.ML_SERVICE_URL ?? 'http://localhost:8000',
      ML_INTERNAL_TOKEN: process.env.ML_INTERNAL_TOKEN || undefined,
      ML_TIMEOUT_MS: 5_000,
    }),
  });
  try {
    const rows = await database.db
      .selectFrom('listings')
      .select(['id', 'tenant_id'])
      .where('is_synthetic', '=', true)
      .orderBy('created_at')
      .execute();
    let claims = 0;
    let flagged = 0;
    for (const r of rows) {
      const ctx = { tenantId: r.tenant_id, userId: null };
      const input = await store.loadInput(ctx, r.id);
      if (!input) continue;
      const { detail } = await analyzeListing({ store, detector, verifier }, ctx, { tenantId: r.tenant_id, requestId: 'seed' }, input, {
        listingId: r.id,
      });
      claims += detail.claims.length;
      flagged += detail.claims.filter((c) => c.finalVerdict === 'potentially_misleading').length;
    }
    console.log(`phân tích heuristic + thẩm định: ${rows.length} sản phẩm, ${claims} claim, ${flagged} claim có khả năng gây hiểu lầm`);
  } finally {
    await database.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
