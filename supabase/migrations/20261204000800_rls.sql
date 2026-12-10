-- G1 · 0008 - Row Level Security tách dữ liệu theo tenant

-- SECURITY DEFINER để tránh đệ quy RLS khi đọc bảng users từ trong policy
create or replace function app.tenant_of_user(p_user uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select tenant_id from public.users where id = p_user
$$;

-- Tenant hiện hành:
--  * Khi chạy dưới role app_api (Fastify): đọc từ biến giao dịch app.tenant_id do API đặt.
--  * Khi chạy dưới role khác (vd authenticated qua Supabase): suy ra từ auth.uid().
-- Biến app.tenant_id chỉ được tin khi current_user = 'app_api', nên client khác không tự đặt tenant cho mình được.
-- Hàm là SECURITY INVOKER để current_user phản ánh đúng role đang truy vấn.
create or replace function app.current_tenant_id() returns uuid
language sql stable as $$
  select case
    when current_user = 'app_api'
      then nullif(current_setting('app.tenant_id', true), '')::uuid
    else app.tenant_of_user(auth.uid())
  end
$$;

create or replace function app.current_user_id() returns uuid
language sql stable as $$
  select case
    when current_user = 'app_api'
      then nullif(current_setting('app.user_id', true), '')::uuid
    else auth.uid()
  end
$$;

-- Định nghĩa 2 tầng: phần invoker lấy user hiện hành (phụ thuộc current_user),
-- phần definer đọc cờ is_platform_admin mà không vướng RLS.
create or replace function app.user_is_platform_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select is_platform_admin from public.users where id = p_user), false)
$$;

create or replace function app.is_platform_admin() returns boolean
language sql stable as $$
  select app.user_is_platform_admin(app.current_user_id())
$$;

revoke all on function app.tenant_of_user(uuid) from public, anon, authenticated;
grant execute on function app.tenant_of_user(uuid) to app_api;

-- Áp policy cách ly tenant cho mọi bảng có tenant_id NOT NULL
do $$
declare
  t text;
begin
  foreach t in array array[
    'api_keys', 'webhooks', 'webhook_deliveries', 'sellers', 'batch_jobs', 'listings',
    'listing_assets', 'fiber_components', 'claims', 'listing_certifications', 'verifications',
    'risk_scores', 'reviews', 'survey_responses', 'financial_scenarios'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy tenant_isolation on public.%I using (tenant_id = app.current_tenant_id()) '
      'with check (tenant_id = app.current_tenant_id())', t);
  end loop;
end $$;

-- tenants: chỉ thấy tenant của mình
alter table public.tenants enable row level security;
create policy tenant_self on public.tenants
  using (id = app.current_tenant_id())
  with check (id = app.current_tenant_id());

-- users: thấy thành viên cùng tenant
alter table public.users enable row level security;
create policy users_same_tenant on public.users
  using (tenant_id = app.current_tenant_id())
  with check (tenant_id = app.current_tenant_id());

-- llm_calls / usage_metrics: tenant_id có thể null (lệnh gọi hệ thống) → chỉ thấy của tenant mình
alter table public.llm_calls enable row level security;
create policy tenant_isolation on public.llm_calls
  using (tenant_id = app.current_tenant_id())
  with check (tenant_id = app.current_tenant_id());

alter table public.usage_metrics enable row level security;
create policy tenant_isolation on public.usage_metrics
  using (tenant_id = app.current_tenant_id())
  with check (tenant_id = app.current_tenant_id());

-- audit_logs: đọc + ghi thêm trong tenant (update/delete đã bị trigger chặn)
alter table public.audit_logs enable row level security;
create policy audit_select on public.audit_logs for select
  using (tenant_id = app.current_tenant_id());
create policy audit_insert on public.audit_logs for insert
  with check (tenant_id = app.current_tenant_id());

-- rules / certification_schemes: mọi người đọc (bản active), chỉ platform admin ghi
alter table public.rules enable row level security;
create policy rules_read on public.rules for select using (active or app.is_platform_admin());
create policy rules_admin_write on public.rules for all
  using (app.is_platform_admin()) with check (app.is_platform_admin());

alter table public.certification_schemes enable row level security;
create policy schemes_read on public.certification_schemes for select using (true);
create policy schemes_admin_write on public.certification_schemes for all
  using (app.is_platform_admin()) with check (app.is_platform_admin());

-- certifications: đọc sổ đăng ký chung + hồ sơ riêng của tenant; ghi hồ sơ riêng, hoặc sổ chung nếu là platform admin
alter table public.certifications enable row level security;
create policy certs_read on public.certifications for select
  using (tenant_id is null or tenant_id = app.current_tenant_id());
create policy certs_write_own on public.certifications for all
  using (tenant_id = app.current_tenant_id() or (tenant_id is null and app.is_platform_admin()))
  with check (tenant_id = app.current_tenant_id() or (tenant_id is null and app.is_platform_admin()));
