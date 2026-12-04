-- G1 · 0004 — Tri thức dùng chung: bộ quy tắc pháp lý, hệ thống chứng nhận, hồ sơ chứng nhận
-- Các bảng này dùng chung cho mọi tenant; chỉ platform admin được ghi (xem RLS).

create table public.rules (
  id               uuid primary key default gen_random_uuid(),
  -- Mã mà LLM giám khảo phải trích, vd 'EU-UCPD-ANNEXI-4a'
  rule_code        text not null unique check (rule_code ~ '^[A-Z0-9][A-Za-z0-9().\-]+$'),
  source           public.rule_source not null,
  jurisdiction     public.jurisdiction not null,
  article_ref      text not null,
  title            text not null,
  body             text not null,
  -- true = nội dung là bản diễn giải, không phải trích nguyên văn văn bản pháp luật
  is_paraphrase    boolean not null default true,
  claim_types      public.claim_type[] not null default '{}',
  source_url       text,
  version          integer not null default 1,
  effective_from   date,
  active           boolean not null default true,
  embedding        extensions.vector(384),
  embedding_model  text,
  tsv              tsvector generated always as (
                     setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                     setweight(to_tsvector('english', coalesce(body, '')), 'B')
                   ) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index rules_embedding_idx on public.rules using hnsw (embedding extensions.vector_cosine_ops);
create index rules_tsv_idx on public.rules using gin (tsv);
create index rules_claim_types_idx on public.rules using gin (claim_types);
create index rules_jurisdiction_idx on public.rules (jurisdiction) where active;
create trigger rules_touch before update on public.rules
  for each row execute function app.touch_updated_at();

create table public.certification_schemes (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,                  -- GOTS, GRS, OEKO_TEX_100…
  name          text not null,
  aliases       text[] not null default '{}',          -- các cách viết thường gặp trên trang sản phẩm
  -- Hệ thống chứng nhận này có thể làm căn cứ cho loại thuộc tính nào
  covers        text[] not null default '{}',          -- organic_fiber, recycled_content, chemical_safety…
  owner_org     text,
  registry_url  text,
  notes         text,
  created_at    timestamptz not null default now()
);
create index certification_schemes_aliases_idx on public.certification_schemes using gin (aliases);

create table public.certifications (
  id           uuid primary key default gen_random_uuid(),
  -- null = sổ đăng ký dùng chung; khác null = hồ sơ riêng tenant tự nạp
  tenant_id    uuid references public.tenants (id) on delete cascade,
  scheme_id    uuid not null references public.certification_schemes (id) on delete restrict,
  license_no   text not null,
  holder_name  text not null,
  scope        text,
  status       public.cert_status not null default 'unknown',
  valid_from   date,
  valid_to     date,
  is_demo      boolean not null default false,          -- bản ghi giả lập cho demo
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create unique index certifications_scheme_license_uq
  on public.certifications (scheme_id, upper(license_no), coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index certifications_holder_trgm_idx
  on public.certifications using gin (holder_name extensions.gin_trgm_ops);
create trigger certifications_touch before update on public.certifications
  for each row execute function app.touch_updated_at();

-- Chứng nhận khai báo trên từng sản phẩm (raw) và kết quả đối chiếu
create table public.listing_certifications (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants (id) on delete cascade,
  listing_id        uuid not null references public.listings (id) on delete cascade,
  claim_id          uuid references public.claims (id) on delete set null,
  raw_label         text not null,
  license_no_raw    text,
  scheme_id         uuid references public.certification_schemes (id) on delete set null,
  certification_id  uuid references public.certifications (id) on delete set null,
  created_at        timestamptz not null default now()
);
create index listing_certifications_listing_idx on public.listing_certifications (listing_id);
