-- G2 · 0010 — Sửa current_tenant_id / current_user_id để role app_api không cần quyền trên schema auth
--
-- Bản SQL ở 0008 bị planner inline vào policy RLS; khi inline, Postgres kiểm tra quyền trên mọi hàm
-- trong biểu thức (kể cả auth.uid() ở nhánh CASE không bao giờ chạy) → app_api gặp
-- "permission denied for schema auth". Viết lại bằng plpgsql: mỗi câu lệnh chỉ được lập kế hoạch khi
-- thực sự chạy tới, nên app_api không chạm vào auth.uid(). Ngữ nghĩa giữ nguyên; hàm vẫn STABLE
-- và SECURITY INVOKER để current_user phản ánh đúng role đang truy vấn.

create or replace function app.current_tenant_id() returns uuid
language plpgsql stable as $$
begin
  if current_user = 'app_api' then
    return nullif(current_setting('app.tenant_id', true), '')::uuid;
  end if;
  return app.tenant_of_user(auth.uid());
end
$$;

create or replace function app.current_user_id() returns uuid
language plpgsql stable as $$
begin
  if current_user = 'app_api' then
    return nullif(current_setting('app.user_id', true), '')::uuid;
  end if;
  return auth.uid();
end
$$;
