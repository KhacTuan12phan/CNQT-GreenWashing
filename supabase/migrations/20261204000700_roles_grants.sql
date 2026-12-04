-- G1 · 0007 — Role ứng dụng và phân quyền
--
-- Mô hình truy cập:
--  * Fastify kết nối bằng user `postgres` (DATABASE_URL). Mỗi request của tenant chạy trong transaction:
--      SET LOCAL ROLE app_api; set_config('app.tenant_id', …, true); set_config('app.user_id', …, true)
--    → app_api không phải chủ bảng, không có BYPASSRLS nên luôn bị RLS ràng buộc.
--  * Tác vụ hệ thống (onboarding, tra API key theo hash, seed, migration) chạy bằng `postgres`
--    (chủ bảng, không bật FORCE RLS) và được kiểm soát ở tầng API.
--  * Web KHÔNG đọc/ghi bảng qua PostgREST: thu hồi quyền của anon/authenticated để không lộ bề mặt tấn công
--    (vd người dùng tự sửa role của mình qua REST).

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_api') then
    create role app_api nologin noinherit;
  end if;
end $$;

grant app_api to current_user;

grant usage on schema public, app, extensions to app_api;

-- Bảng tenant-scoped: đầy đủ CRUD (RLS giới hạn trong tenant)
grant select, insert, update, delete on
  public.api_keys, public.webhooks, public.webhook_deliveries,
  public.sellers, public.batch_jobs, public.listings, public.listing_assets,
  public.fiber_components, public.claims, public.listing_certifications,
  public.verifications, public.risk_scores, public.reviews,
  public.llm_calls, public.usage_metrics, public.survey_responses, public.financial_scenarios
to app_api;

-- tenants: chỉ đọc và sửa tên/cấu hình của chính mình; tạo tenant đi qua luồng onboarding (hệ thống)
grant select on public.tenants to app_api;
grant update (name, settings) on public.tenants to app_api;

-- users: đọc thành viên cùng tenant; chỉ sửa được role/tên/ngôn ngữ — KHÔNG sửa được is_platform_admin, tenant_id
grant select, delete on public.users to app_api;
grant update (role, display_name, locale) on public.users to app_api;

-- audit_logs: chỉ đọc và ghi thêm
grant select, insert on public.audit_logs to app_api;

-- Tri thức dùng chung: đọc; certifications có thêm bản ghi riêng tenant
grant select on public.rules, public.certification_schemes to app_api;
grant select, insert, update, delete on public.certifications to app_api;

grant usage, select on all sequences in schema public to app_api;
grant execute on all functions in schema app to app_api;

-- Thu hồi quyền mặc định Supabase cấp cho anon/authenticated trên các bảng của ứng dụng
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
