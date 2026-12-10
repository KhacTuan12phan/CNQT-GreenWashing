-- G1 · 0002 - Tenant, người dùng, API key, webhook

create table public.tenants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  type        public.tenant_type not null,
  plan        text not null default 'free',
  -- τ, c_FN/c_FP, λ, top-k mặc định… (xem tenantSettingsSchema)
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger tenants_touch before update on public.tenants
  for each row execute function app.touch_updated_at();

-- Hồ sơ người dùng ứng dụng. Email KHÔNG chép sang đây (đã có trong auth.users) để giảm dữ liệu cá nhân.
-- MVP: mỗi người dùng thuộc đúng một tenant.
create table public.users (
  id                 uuid primary key references auth.users (id) on delete cascade,
  tenant_id          uuid not null references public.tenants (id) on delete cascade,
  role               public.member_role not null default 'viewer',
  display_name       text,
  locale             text not null default 'vi' check (locale in ('vi', 'en')),
  is_platform_admin  boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index users_tenant_idx on public.users (tenant_id);
create trigger users_touch before update on public.users
  for each row execute function app.touch_updated_at();

create table public.api_keys (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id) on delete cascade,
  name                text not null,
  prefix              text not null unique,            -- phần hiển thị, vd cnqt_live_ab12cd34
  key_hash            bytea not null unique,           -- SHA-256 của toàn bộ key
  scopes              text[] not null default array['listings:write','listings:read','jobs:read'],
  rate_limit_per_min  integer not null default 60 check (rate_limit_per_min > 0),
  monthly_quota       integer check (monthly_quota is null or monthly_quota > 0),
  used_in_period      integer not null default 0,
  period_start        date not null default date_trunc('month', now())::date,
  expires_at          timestamptz,
  last_used_at        timestamptz,
  revoked_at          timestamptz,
  rotated_from        uuid references public.api_keys (id) on delete set null,
  created_by          uuid references public.users (id) on delete set null,
  created_at          timestamptz not null default now()
);
create index api_keys_tenant_idx on public.api_keys (tenant_id) where revoked_at is null;

create table public.webhooks (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  url         text not null check (url ~* '^https?://'),
  events      text[] not null,
  secret_enc  bytea not null,                          -- AES-256-GCM (APP_ENCRYPTION_KEY)
  active      boolean not null default true,
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index webhooks_tenant_idx on public.webhooks (tenant_id);
create trigger webhooks_touch before update on public.webhooks
  for each row execute function app.touch_updated_at();

create table public.webhook_deliveries (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants (id) on delete cascade,
  webhook_id     uuid not null references public.webhooks (id) on delete cascade,
  event          text not null,
  payload        jsonb not null,
  status_code    integer,
  attempt        integer not null default 0,
  next_retry_at  timestamptz,
  delivered_at   timestamptz,
  error          text,
  created_at     timestamptz not null default now()
);
create index webhook_deliveries_pending_idx on public.webhook_deliveries (next_retry_at)
  where delivered_at is null;
create index webhook_deliveries_tenant_idx on public.webhook_deliveries (tenant_id, created_at desc);
