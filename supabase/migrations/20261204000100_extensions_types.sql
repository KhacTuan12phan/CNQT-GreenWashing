-- G1 · 0001 - Extensions, schema phụ trợ và kiểu enum
-- Giữ đồng bộ với packages/shared/src/enums.ts

create extension if not exists vector with schema extensions;   -- pgvector
create extension if not exists pgcrypto with schema extensions; -- gen_random_uuid, digest
create extension if not exists pg_trgm with schema extensions;  -- khớp mờ tên chứng nhận/đơn vị

create schema if not exists app;
comment on schema app is 'Hàm hỗ trợ RLS và tiện ích nội bộ của CNQT_Greenwashing';

create type public.tenant_type     as enum ('marketplace', 'brand', 'regulator');
create type public.member_role     as enum ('owner', 'admin', 'reviewer', 'analyst', 'viewer');
create type public.claim_type      as enum ('C1_generic', 'C2_material', 'C3_certification',
                                            'C4_climate', 'C5_end_of_life', 'C6_collection');
create type public.claim_source    as enum ('title', 'description', 'bullet', 'badge', 'composition');
create type public.verify_branch   as enum ('attribute', 'certification', 'legal');
create type public.verdict         as enum ('substantiated', 'potentially_misleading', 'insufficient_info');
create type public.jurisdiction    as enum ('EU', 'UK', 'US');
create type public.rule_source     as enum ('EU_2024_825', 'UK_CMA_GCC', 'US_FTC_GREEN_GUIDES', 'US_FTC_TEXTILE');
create type public.cert_status     as enum ('valid', 'expired', 'suspended', 'withdrawn', 'unknown');
create type public.job_status      as enum ('queued', 'running', 'completed', 'failed', 'cancelled');
create type public.review_decision as enum ('confirm', 'reject', 'escalate');
create type public.fiber_family    as enum ('natural', 'synthetic', 'regenerated_cellulosic', 'animal', 'other');

-- Trigger cập nhật updated_at
create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
