-- G1 · 0005 — Gọi LLM, thẩm định ba nhánh, điểm rủi ro, rà soát của con người

-- Đặt trước verifications vì verifications tham chiếu llm_calls
create table public.llm_calls (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid references public.tenants (id) on delete cascade,
  purpose        text not null,                        -- claim_extraction, legal_judge, rewrite_suggestion…
  model          text not null,
  prompt_hash    bytea not null,                       -- SHA-256 của prompt đã render; không lưu prompt thô
  schema_name    text,
  input_tokens   integer,
  output_tokens  integer,
  latency_ms     integer,
  cost_usd       numeric(12, 6),
  status         text not null check (status in ('ok', 'error', 'refused', 'invalid_output')),
  retries        smallint not null default 0,
  error          text,
  response       jsonb,
  created_at     timestamptz not null default now()
);
create index llm_calls_tenant_created_idx on public.llm_calls (tenant_id, created_at desc);
create index llm_calls_created_brin on public.llm_calls using brin (created_at);

create table public.verifications (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id) on delete cascade,
  listing_id          uuid not null references public.listings (id) on delete cascade,
  claim_id            uuid references public.claims (id) on delete cascade,
  branch              public.verify_branch not null,
  verdict             public.verdict not null,
  evidence            jsonb not null default '{}'::jsonb,
  rule_id             uuid references public.rules (id) on delete restrict,
  retrieved_rule_ids  uuid[] not null default '{}',
  citation_valid      boolean,
  delta_f             numeric(6, 2),                    -- Δf = s_claim − s_stated (nhánh a)
  tau                 numeric(6, 2),                    -- ngưỡng τ đã dùng
  llm_call_id         uuid references public.llm_calls (id) on delete set null,
  created_at          timestamptz not null default now(),
  -- Ép trích dẫn tại tầng DB: nhánh pháp lý muốn kết luận (khác "chưa đủ thông tin")
  -- thì phải trích đúng một rule nằm trong tập rule đã truy xuất.
  constraint legal_citation_in_retrieved check (
    branch <> 'legal'
    or verdict = 'insufficient_info'
    or (rule_id is not null and rule_id = any (retrieved_rule_ids))
  )
);
create index verifications_listing_idx on public.verifications (listing_id);
create index verifications_claim_idx on public.verifications (claim_id);
create index verifications_tenant_branch_idx on public.verifications (tenant_id, branch, verdict);

create table public.risk_scores (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  listing_id     uuid not null references public.listings (id) on delete cascade,
  p_hat          numeric(6, 5) not null check (p_hat between 0 and 1),    -- xác suất đã hiệu chỉnh
  p_raw          numeric(6, 5) check (p_raw is null or p_raw between 0 and 1),
  calibration    text,                                 -- isotonic | platt | none
  model_version  text not null,
  base_value     numeric,
  -- [{feature, value, shap, links: {claim_ids: [], field: '', rule_codes: []}}]
  shap_values    jsonb not null default '[]'::jsonb,
  features       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index risk_scores_listing_idx on public.risk_scores (listing_id, created_at desc);
create index risk_scores_tenant_p_idx on public.risk_scores (tenant_id, p_hat desc);

create table public.reviews (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id) on delete cascade,
  listing_id          uuid not null references public.listings (id) on delete cascade,
  claim_id            uuid references public.claims (id) on delete set null,
  reviewer_id         uuid references public.users (id) on delete set null,
  decision            public.review_decision not null,
  note                text,
  explanation_rating  smallint check (explanation_rating between 1 and 5),
  mode                text not null default 'tool' check (mode in ('manual', 'tool')),
  started_at          timestamptz,
  finished_at         timestamptz,
  duration_ms         integer generated always as (
                        case when started_at is not null and finished_at is not null
                             then (extract(epoch from (finished_at - started_at)) * 1000)::integer end
                      ) stored,
  created_at          timestamptz not null default now(),
  check (finished_at is null or started_at is null or finished_at >= started_at)
);
create index reviews_listing_idx on public.reviews (listing_id);
create index reviews_tenant_created_idx on public.reviews (tenant_id, created_at desc);
