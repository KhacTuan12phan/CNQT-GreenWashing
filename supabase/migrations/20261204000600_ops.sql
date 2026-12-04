-- G1 · 0006 — Audit log (chỉ ghi thêm, có chuỗi băm), số liệu sử dụng, khảo sát SUS, kịch bản tài chính

create table public.audit_logs (
  id                bigint generated always as identity primary key,
  -- Không cascade/set null: audit log phải giữ nguyên định danh kể cả khi user/key/tenant bị xoá
  tenant_id         uuid references public.tenants (id) on delete restrict,
  actor_user_id     uuid,
  actor_api_key_id  uuid,
  action            text not null,                     -- vd api_key.create, review.confirm
  entity_type       text not null,
  entity_id         text,
  before            jsonb,
  after             jsonb,
  request_id        text,
  prev_hash         bytea,
  hash              bytea not null,
  created_at        timestamptz not null default now()
);
create index audit_logs_tenant_created_idx on public.audit_logs (tenant_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- Chuỗi băm theo tenant: hash = SHA-256(prev_hash || nội dung bản ghi). Sửa một bản ghi sẽ làm gãy chuỗi.
create or replace function app.audit_logs_chain() returns trigger
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_prev bytea;
begin
  -- Khoá theo tenant để hai giao dịch đồng thời không rẽ nhánh chuỗi
  perform pg_advisory_xact_lock(hashtextextended(coalesce(new.tenant_id::text, 'platform'), 42));
  select hash into v_prev from public.audit_logs
   where tenant_id is not distinct from new.tenant_id
   order by id desc limit 1;
  new.created_at := coalesce(new.created_at, now());
  new.prev_hash := v_prev;
  new.hash := extensions.digest(
    coalesce(encode(v_prev, 'hex'), '') || '|' ||
    coalesce(new.tenant_id::text, '') || '|' ||
    coalesce(new.actor_user_id::text, '') || '|' ||
    coalesce(new.actor_api_key_id::text, '') || '|' ||
    new.action || '|' || new.entity_type || '|' || coalesce(new.entity_id, '') || '|' ||
    coalesce(new.before::text, '') || '|' || coalesce(new.after::text, '') || '|' ||
    coalesce(new.request_id, '') || '|' || new.created_at::text,
    'sha256');
  return new;
end $$;

create trigger audit_logs_chain before insert on public.audit_logs
  for each row execute function app.audit_logs_chain();

create or replace function app.audit_logs_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_logs là bảng chỉ ghi thêm (append-only)';
end $$;

create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function app.audit_logs_immutable();

create table public.usage_metrics (
  id           bigint generated always as identity primary key,
  tenant_id    uuid references public.tenants (id) on delete cascade,
  api_key_id   uuid references public.api_keys (id) on delete set null,
  route        text not null,
  method       text not null,
  status_code  integer not null,
  latency_ms   integer not null,
  items        integer not null default 0,             -- số sản phẩm xử lý trong request
  created_at   timestamptz not null default now()
);
create index usage_metrics_tenant_created_idx on public.usage_metrics (tenant_id, created_at desc);
create index usage_metrics_created_brin on public.usage_metrics using brin (created_at);

-- SUS: 10 câu, thang 1–5. Điểm = 2.5 × [Σ(câu lẻ − 1) + Σ(5 − câu chẵn)]
create table public.survey_responses (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  user_id     uuid references public.users (id) on delete set null,
  instrument  text not null default 'SUS' check (instrument = 'SUS'),
  answers     smallint[] not null check (
                cardinality(answers) = 10
                and 1 <= all (answers) and 5 >= all (answers)
              ),
  sus_score   numeric(5, 2) generated always as (
                2.5 * (
                  (answers[1] - 1) + (5 - answers[2]) + (answers[3] - 1) + (5 - answers[4]) +
                  (answers[5] - 1) + (5 - answers[6]) + (answers[7] - 1) + (5 - answers[8]) +
                  (answers[9] - 1) + (5 - answers[10])
                )
              ) stored,
  created_at  timestamptz not null default now()
);
create index survey_responses_tenant_idx on public.survey_responses (tenant_id, created_at desc);

create table public.financial_scenarios (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  kind           text not null check (kind in ('hedonic', 'ec_curve', 'epe', 'roi_npv')),
  params         jsonb not null default '{}'::jsonb,
  results        jsonb,
  data_snapshot  jsonb,                                -- số sản phẩm + hash dữ liệu đầu vào khi chạy
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index financial_scenarios_tenant_idx on public.financial_scenarios (tenant_id, kind, created_at desc);
