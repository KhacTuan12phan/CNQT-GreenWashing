-- G1 · 0003 — Người bán, lô xử lý, sản phẩm, thành phần sợi, tuyên bố xanh

create table public.sellers (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants (id) on delete cascade,
  external_id      text not null,
  name             text not null,
  annual_turnover  numeric(16, 2) check (annual_turnover is null or annual_turnover >= 0), -- T_j cho EPE
  currency         char(3) not null default 'EUR',
  created_at       timestamptz not null default now(),
  unique (tenant_id, external_id)
);

create table public.batch_jobs (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  status       public.job_status not null default 'queued',
  total        integer not null default 0,
  processed    integer not null default 0,
  failed       integer not null default 0,
  source_path  text,                                   -- đường dẫn Supabase Storage của CSV
  error        text,
  created_by   uuid references public.users (id) on delete set null,
  api_key_id   uuid references public.api_keys (id) on delete set null,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index batch_jobs_tenant_idx on public.batch_jobs (tenant_id, created_at desc);

create table public.listings (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  seller_id       uuid references public.sellers (id) on delete set null,
  batch_job_id    uuid references public.batch_jobs (id) on delete set null,
  external_id     text,
  title           text not null,
  description     text not null default '',
  bullets         text[] not null default '{}',
  badges          text[] not null default '{}',
  composition_raw text not null default '',
  price           numeric(12, 2) check (price is null or price >= 0),
  currency        char(3) not null default 'EUR',
  brand           text,
  category        text,
  review_count    integer check (review_count is null or review_count >= 0),
  est_revenue     numeric(16, 2) check (est_revenue is null or est_revenue >= 0),
  status          public.job_status not null default 'queued',
  input_hash      bytea,                               -- SHA-256 đầu vào chuẩn hoá, dùng chống trùng
  -- Nhãn thật (ground truth) để huấn luyện/đánh giá; chỉ đến từ rà soát của con người hoặc dataset có nhãn
  gt_label        boolean,
  gt_source       text,
  is_synthetic    boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, external_id)
);
create index listings_tenant_created_idx on public.listings (tenant_id, created_at desc);
create index listings_seller_idx on public.listings (seller_id);
create index listings_batch_idx on public.listings (batch_job_id) where batch_job_id is not null;
create index listings_brand_idx on public.listings (tenant_id, brand);
create trigger listings_touch before update on public.listings
  for each row execute function app.touch_updated_at();

create table public.listing_assets (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references public.tenants (id) on delete cascade,
  listing_id            uuid not null references public.listings (id) on delete cascade,
  kind                  text not null check (kind in ('product', 'certificate')),
  cloudinary_public_id  text not null,
  secure_url            text not null,
  width                 integer,
  height                integer,
  created_at            timestamptz not null default now()
);
create index listing_assets_listing_idx on public.listing_assets (listing_id);

create table public.fiber_components (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants (id) on delete cascade,
  listing_id        uuid not null references public.listings (id) on delete cascade,
  ord               smallint not null,
  raw_token         text not null,
  fiber             text not null,                     -- tên chuẩn hoá: polyester, cotton, viscose, lyocell…
  family            public.fiber_family not null,
  is_recycled       boolean not null default false,
  is_organic        boolean not null default false,
  share_pct         numeric(5, 2) check (share_pct is null or share_pct between 0 and 100),
  -- "bamboo" thực chất là viscose/rayon tái sinh từ tre (FTC 16 CFR 303.7)
  bamboo_marketing  boolean not null default false,
  created_at        timestamptz not null default now()
);
create index fiber_components_listing_idx on public.fiber_components (listing_id);

create table public.claims (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references public.tenants (id) on delete cascade,
  listing_id         uuid not null references public.listings (id) on delete cascade,
  type               public.claim_type not null,
  source             public.claim_source not null,
  source_index       smallint,                         -- vị trí bullet/badge nếu có
  text               text not null,
  span_start         integer check (span_start is null or span_start >= 0),
  span_end           integer check (span_end is null or span_end >= span_start),
  specificity        numeric(3, 2) check (specificity is null or specificity between 0 and 1),
  target_fiber       text,
  claimed_share_pct  numeric(5, 2) check (claimed_share_pct is null or claimed_share_pct between 0 and 100), -- s_claim
  detector           text not null check (detector in ('llm', 'heuristic')),
  confidence         numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  final_verdict      public.verdict,
  needs_review       boolean not null default false,
  created_at         timestamptz not null default now()
);
create index claims_listing_idx on public.claims (listing_id);
create index claims_tenant_type_idx on public.claims (tenant_id, type);
create index claims_needs_review_idx on public.claims (tenant_id) where needs_review;
