# CNQT_Greenwashing

Nền tảng PaaS đa người thuê (multi-tenant) phát hiện, thẩm định và chấm điểm rủi ro **tẩy xanh (greenwashing)** trên trang sản phẩm thời trang của sàn thương mại điện tử.

> **Nguyên tắc có trách nhiệm:** hệ thống chỉ **xếp hạng / gợi ý** để con người rà soát, không tự kết luận pháp lý hay xử phạt. Mọi quyết định được ghi audit log (chỉ ghi thêm, có chuỗi băm). Hệ thống không xử lý dữ liệu cá nhân trong nội dung sản phẩm.

## Trạng thái

| Giai đoạn | Nội dung                                                                                                       | Trạng thái |
| --------- | -------------------------------------------------------------------------------------------------------------- | ---------- |
| **G1**    | Monorepo, schema DB + RLS + seed, Auth + tenant + API key + webhook (đăng ký)                                  | ✅         |
| **G2**    | Tách thành phần sợi, phát hiện/phân loại tuyên bố C1-C6 (LLM + heuristic), ingestion, trang Analyze / Sản phẩm | ✅         |
| G3        | Thẩm định ba chiều (thuộc tính, chứng nhận, quy tắc pháp lý pgvector + BM25 + LLM giám khảo)                   | ✅         |
| G4        | XGBoost + SHAP + hiệu chỉnh xác suất                                                                           | ⏳         |
| G5        | Batch CSV + queue + hàng đợi rà soát + gửi webhook                                                             | ⏳         |
| G6        | Lớp tài chính: hedonic, EC(t), EPE, ROI/NPV                                                                    | ⏳         |
| G7        | Metrics, SUS, OpenAPI hoàn chỉnh, tối ưu, deploy                                                               | ⏳         |

## Kiến trúc

```mermaid
flowchart LR
  subgraph Client
    W[Next.js web<br/>apps/web · Vercel]
    X[Hệ thống bên ngoài]
  end
  subgraph Backend
    A[Fastify API gateway<br/>apps/api]
    M[FastAPI ML service<br/>services/ml]
  end
  subgraph Supabase
    SA[Supabase Auth<br/>magic link]
    DB[(Postgres + pgvector<br/>RLS theo tenant)]
    ST[Storage · CSV]
  end
  LLM[Anthropic Messages API]
  CL[Cloudinary]

  W -- "Bearer JWT (Supabase)" --> A
  X -- "x-api-key" --> A
  W -. đăng nhập .-> SA
  A -- "SET LOCAL ROLE app_api<br/>app.tenant_id" --> DB
  A -- "pg-boss (G5)" --> DB
  A -- HTTP nội bộ --> M
  A --> LLM
  A -- signed upload --> CL
  A --> ST
```

**Luồng xử lý một sản phẩm (G2-G4):**

```mermaid
flowchart TD
  I[Đầu vào: title, description, bullets, badges,<br/>thành phần sợi, chứng nhận, giá…] --> N[Chuẩn hoá + tách sợi<br/>sợi, tỉ lệ %; bamboo ≠ viscose]
  N --> C[Phát hiện tuyên bố xanh<br/>phân loại C1-C6]
  C --> VA[a. Nhất quán thuộc tính<br/>Δf = s_claim − s_stated]
  C --> VB[b. Bằng chứng chứng nhận<br/>đối chiếu hệ thống + số giấy phép]
  C --> VC[c. Neo quy tắc pháp lý<br/>BM25 + pgvector top-k → LLM giám khảo<br/>bắt buộc trích rule trong tập truy xuất]
  VA & VB & VC --> G{Quy tắc gộp}
  G -- bất đồng --> H[Hàng đợi rà soát<br/>con người quyết định]
  G --> R[Điểm rủi ro XGBoost + SHAP]
```

### Mô hình bảo mật dữ liệu

- **Web không đọc DB trực tiếp.** Supabase chỉ dùng cho Auth; mọi dữ liệu nghiệp vụ đi qua Fastify để audit log và rate limit nhất quán. Quyền của `anon`/`authenticated` trên các bảng ứng dụng bị thu hồi.
- **RLS là lớp chặn thứ hai.** Mỗi request của tenant chạy trong transaction `SET LOCAL ROLE app_api` + `set_config('app.tenant_id', …)`. Role `app_api` không phải chủ bảng và không có BYPASSRLS, nên kể cả code API có lỗi cũng không đọc/ghi được dữ liệu tenant khác. `app_api` không được sửa `is_platform_admin`/`tenant_id` (quyền theo cột).
- **API key:** `cnqt_<test|live>_<prefix8>_<secret32>`, DB chỉ lưu SHA-256; hiển thị một lần. Có scope, giới hạn/phút, hạn mức/tháng, hết hạn, xoay key, thu hồi.
- **Webhook:** secret mã hoá AES-256-GCM (`APP_ENCRYPTION_KEY`), ký `x-cnqt-signature: t=<unix>,v1=<HMAC-SHA256>`.
- **Audit log:** bảng chỉ ghi thêm (trigger chặn UPDATE/DELETE), chuỗi băm theo tenant.
- **Trích dẫn pháp lý ép ở tầng DB:** ràng buộc `legal_citation_in_retrieved` - kết luận nhánh pháp lý phải trích rule nằm trong tập đã truy xuất.

## Cấu trúc monorepo

```
apps/web          Next.js 16 (App Router) + Tailwind 4 + shadcn/ui + React Query + next-intl (vi/en)
apps/api          Fastify 5 + zod + OpenAPI (/docs) + Kysely
services/ml       FastAPI: /v1/embed (sentence-transformers, G3); XGBoost/SHAP ở G4
packages/shared   zod schemas, enums, types dùng chung
supabase/
  migrations/     SQL migrations (extensions, tenancy, catalog, knowledge, assessment, ops, grants, RLS)
  seed/data/      rules.json, certification_schemes.json, tenants.json (+ bộ sinh sản phẩm demo)
```

## Chạy local (Supabase cloud)

### Yêu cầu

- **Node.js ≥ 22.12** (khuyến nghị 24 LTS). Nhiều phụ thuộc (supabase-js, kysely, vitest, tsup) đã bỏ hỗ trợ Node 20.
- **pnpm** (`npm i -g pnpm`)
- Python ≥ 3.11 cho `services/ml` (bắt buộc từ G3)

### 1. Tạo project Supabase

1. Tạo project tại <https://supabase.com/dashboard> (gói Free là đủ cho dev).
2. **Project Settings → API:** lấy Project URL, anon/publishable key, service_role/secret key, và JWT secret (nếu project còn dùng legacy JWT secret).
3. **Connect → Connection string:** chọn **Session pooler** (cổng 5432, user `postgres.<project-ref>`), thay `[YOUR-PASSWORD]` bằng mật khẩu DB - **bỏ cả dấu `[ ]`** → `DATABASE_URL`. Không dùng _Direct_ (`db.<ref>.supabase.co`) nếu mạng không có IPv6: host đó chỉ có IPv6, sẽ lỗi `ENOTFOUND`. _Transaction pooler_ (6543) chưa được kiểm thử với script migrate/seed.
4. **Authentication → URL Configuration:**
   - Site URL: `http://localhost:3000`
   - Redirect URLs: thêm `http://localhost:3000/auth/callback` (và URL production sau này).
5. Supabase Free giới hạn số email gửi mỗi giờ; khi cần nhiều hơn, cấu hình SMTP riêng trong _Authentication → Emails_.

### 2. Cấu hình và cài đặt

```bash
cp .env.example .env        # điền các giá trị ở bước 1 + APP_ENCRYPTION_KEY
pnpm install
pnpm db:migrate             # áp supabase/migrations/*.sql (theo dõi ở app.schema_migrations)
pnpm db:seed                # 51 rules, 15 hệ thống chứng nhận, 30 hồ sơ chứng nhận DEMO, 3 tenant demo, 50 sản phẩm
                            # + chạy phân tích G2 và thẩm định G3 (luật dự phòng, không gọi LLM) cho 50 sản phẩm demo
pnpm db:embed               # (tuỳ chọn, cần services/ml đang chạy) sinh embedding 384 chiều cho rules; --all để làm lại hết
```

Chạy dịch vụ ML cho truy xuất vector (lần đầu tải model ~470 MB):

```bash
cd services/ml && pip install -e ".[ml]" && uvicorn app.main:app --port 8000
```

> `pnpm db:migrate` dùng bảng theo dõi riêng. Nếu muốn dùng `supabase db push` của Supabase CLI thì chỉ dùng một trong hai cách.

### 3. Chạy

```bash
pnpm dev                    # API :4000 (Swagger tại /docs) + Web :3000
```

Mở <http://localhost:3000> → nhập email → mở magic link → tạo tenant mới **hoặc** tham gia tenant demo (khi `ALLOW_DEMO_JOIN=true`).

Cấp quyền quản trị nền tảng (CRUD rules / sổ chứng nhận chung):

```bash
pnpm db:make-admin you@company.com
```

### 4. Gọi API bằng API key

Tạo key ở _Cài đặt → API key_, sau đó:

```bash
curl -H "x-api-key: cnqt_test_XXXXXXXX_YYYYYYYY…" http://localhost:4000/api/v1/whoami
```

Phân tích một sản phẩm (cần scope `listings:write`; mỗi lần gọi bằng API key tốn 1 đơn vị quota):

```bash
curl -X POST http://localhost:4000/api/v1/listings/analyze \
  -H "x-api-key: cnqt_test_…" -H "content-type: application/json" \
  -d '{"externalId":"SKU-1","title":"Eco bamboo tee","composition":"95% bamboo, 5% elastane","description":"Made with sustainable bamboo. 100% biodegradable.","bullets":[],"badges":["OEKO-TEX"]}'
```

| Endpoint                                    | Mô tả                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `POST /api/v1/listings/analyze`             | tạo/cập nhật (theo `externalId`) + tách sợi + phát hiện claim C1-C6                 |
| `POST /api/v1/listings/:id/analyze`         | phân tích lại từ dữ liệu đã lưu (kèm thẩm định lại)                                 |
| `POST /api/v1/listings/:id/verify`          | chỉ chạy lại thẩm định ba nhánh (G3), giữ nguyên claim                              |
| `GET /api/v1/listings`                      | danh sách, lọc `q`, `claimType`, phân trang `limit`/`offset`                        |
| `GET /api/v1/listings/:id`                  | chi tiết: claims (span, s_claim, specificity), sợi, chứng nhận, ảnh, meta phân tích |
| `POST /api/v1/uploads/cloudinary-signature` | chữ ký upload Cloudinary (thư mục `cnqt/<tenant>/<kind>`)                           |
| `POST /api/v1/listings/:id/assets`          | đăng ký ảnh đã upload (chỉ nhận asset trong thư mục của tenant)                     |

Bộ phát hiện claim (`CLAIM_DETECTOR`): `auto` dùng LLM khi có `ANTHROPIC_API_KEY`, không có thì dùng heuristic; `llm` / `heuristic` để ép chế độ. Mọi lời gọi LLM, kể cả khi lỗi hoặc bị từ chối, đều ghi vào `llm_calls` (model, token, chi phí, hash prompt). Khi LLM lỗi, từ chối hoặc trả JSON sai schema, hệ thống tự chuyển sang heuristic và ghi lý do vào `analysis_meta.fallbackReason`. Mỗi trích dẫn LLM trả về phải khớp **nguyên văn** với trường nguồn; không khớp thì bị loại (`droppedClaims`).

Thẩm định ba nhánh (G3) chạy ngay sau mỗi lần phân tích, cho từng claim:

- **(a) Thuộc tính**: Δf = s_claim − s_stated (điểm %) so với ngưỡng τ của tenant (`settings.tau`, mặc định 3). Có thêm kiểm tra "tre" thực chất là viscose và tuyên bố "phân huỷ sinh học" khi phần lớn là sợi tổng hợp.
- **(b) Chứng nhận**: khớp nhãn với hệ thống chứng nhận theo alias, tra số giấy phép trong sổ (trạng thái, hạn, chủ giấy phép), rồi xem hệ thống đó có phủ thuộc tính được tuyên bố (hữu cơ / tái chế) không.
- **(c) Pháp lý**: truy xuất top-k rule theo từng khu vực (`settings.jurisdictions`, `settings.topK`) bằng BM25, cộng xếp hạng vector pgvector (`app.match_rules`) khi có dịch vụ ML; gộp bằng RRF (k = 60). Giám khảo (`LEGAL_JUDGE`) là LLM hoặc luật dự phòng và **chỉ được trích rule trong tập đã truy xuất** của claim đó. Trích dẫn ngoài tập bị hạ về "chưa đủ thông tin" (`citation_invalid`); DB cũng chặn bằng ràng buộc `legal_citation_in_retrieved`.

Kết luận gộp: có nhánh "có khả năng gây hiểu lầm" → gây hiểu lầm; mọi nhánh "có căn cứ" → có căn cứ; còn lại → chưa đủ thông tin. `needs_review` bật khi các nhánh mâu thuẫn, khi kết luận là gây hiểu lầm, hoặc khi trích dẫn không hợp lệ. Đây là gợi ý cho người rà soát, không phải kết luận pháp lý.

Batch (`/listings/batch`, `GET /api/v1/jobs/:id`) bổ sung ở G5.

### 5. Kiểm thử

```bash
pnpm test        # unit test (shared, api) - không cần DB
pnpm typecheck
pnpm lint
```

Integration test RLS (`apps/api/test/rls.int.test.ts`) chạy khi có `TEST_DATABASE_URL` trỏ tới DB đã migrate; mọi thay đổi nằm trong transaction và bị rollback.

ML service:

```bash
cd services/ml
python -m venv .venv && . .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
pytest
uvicorn app.main:app --reload --port 8000
```

### Docker Compose (tuỳ chọn)

```bash
docker compose up --build    # api :4000, web :3000, ml :8000 - DB vẫn là Supabase cloud
```

## Biến môi trường

Xem chú thích đầy đủ trong [.env.example](.env.example).

| Biến                                                                               | Dùng ở       | Ghi chú                                                                |
| ---------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`                                        | api          | service key chỉ ở server (mời thành viên)                              |
| `SUPABASE_JWT_SECRET`                                                              | api          | để trống → xác minh JWT qua JWKS                                       |
| `DATABASE_URL`, `DATABASE_SSL`                                                     | api, scripts | user `postgres`; API tự hạ quyền xuống `app_api`                       |
| `APP_ENCRYPTION_KEY`                                                               | api          | 32 byte base64, mã hoá secret webhook                                  |
| `API_KEY_ENV`                                                                      | api          | `test` / `live`                                                        |
| `ALLOW_DEMO_JOIN`                                                                  | api          | cho phép tham gia tenant demo                                          |
| `WEB_ORIGIN`                                                                       | api          | CORS + link mời                                                        |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL` | web          | nhúng lúc build                                                        |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`                                             | api          | model đọc từ env (mặc định `claude-opus-5-5`)                          |
| `ANTHROPIC_EFFORT`, `ANTHROPIC_TIMEOUT_MS`, `ANTHROPIC_MAX_RETRIES`                | api          | `effort` mặc định `low`; `none` = không gửi                            |
| `LLM_PRICE_INPUT_PER_MTOK`, `LLM_PRICE_OUTPUT_PER_MTOK`                            | api          | ghi đè đơn giá khi tính chi phí                                        |
| `CLAIM_DETECTOR`                                                                   | api          | `auto` \| `llm` \| `heuristic`                                         |
| `CLOUDINARY_*`                                                                     | api          | signed upload; thiếu biến thì endpoint upload trả 503 `NOT_CONFIGURED` |
| `ML_SERVICE_URL`, `ML_INTERNAL_TOKEN`, `ML_TIMEOUT_MS`                             | api, ml      | để trống URL → nhánh pháp lý chỉ dùng BM25                             |
| `LEGAL_JUDGE`                                                                      | api          | `auto` \| `llm` \| `heuristic`                                         |

## Triển khai

| Thành phần      | Nền tảng                  | Ghi chú                                                                                                  |
| --------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| Web             | **Vercel**                | Root directory `apps/web`; đặt 3 biến `NEXT_PUBLIC_*`; thêm domain production vào Supabase Redirect URLs |
| API             | Railway / Render / Fly.io | Dockerfile `apps/api/Dockerfile` (build context = gốc repo); tiến trình chạy lâu (queue ở G5)            |
| ML              | Railway / Render / Fly.io | Dockerfile `services/ml/Dockerfile`; đặt `ML_INTERNAL_TOKEN` ở cả API và ML                              |
| DB/Auth/Storage | **Supabase**              | chạy `pnpm db:migrate` với `DATABASE_URL` production trước khi deploy API                                |

Khi chạy nhiều instance API, rate limit hiện lưu trong bộ nhớ tiến trình - cần chuyển sang store dùng chung (Postgres/Redis).

## Dữ liệu mẫu - lưu ý

- **Bộ quy tắc** (`supabase/seed/data/rules.json`): 51 điều khoản từ EU Directive 2024/825 (sửa đổi UCPD), CMA Green Claims Code, FTC Green Guides (16 CFR 260) và FTC Textile Rules (16 CFR 303). Nội dung là **bản diễn giải** (`is_paraphrase = true`) kèm số điều khoản và link nguồn, **không phải trích nguyên văn**. Cần người có chuyên môn pháp lý đối chiếu trước khi dùng thực tế. Việc mở rộng lên ~120 điều khoản còn chờ người có chuyên môn pháp lý soạn và duyệt.
- **Hồ sơ chứng nhận** là dữ liệu DEMO: đơn vị hư cấu, số giấy phép tiền tố `DEMO-`, không tương ứng chứng nhận thật nào.
- **Sản phẩm demo** (50) được sinh tất định từ các mẫu tẩy xanh điển hình và mẫu mô tả trung thực, đánh dấu `is_synthetic = true`. Nhãn thật (`gt_label`) để trống - chỉ đến từ người rà soát hoặc dataset có nhãn.
- Không có số liệu kết quả nào được hard-code: dashboard và các trang số liệu tính trực tiếp từ DB, hiển thị "Chưa có dữ liệu" khi trống.
