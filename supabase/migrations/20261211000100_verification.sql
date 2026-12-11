-- G3 · 0011 - Thẩm định ba nhánh (thuộc tính, chứng nhận, quy tắc pháp lý)
--
-- listings:
--   verified_at         thời điểm thẩm định gần nhất
--   verification_meta   bộ giám khảo nhánh pháp lý (llm / heuristic), model, cách truy xuất (hybrid / bm25), τ, top-k…
-- verifications:
--   judge        ai đưa ra kết luận: rule (nhánh a, b), llm hoặc heuristic (nhánh c)
--   reason       mã lý do để giao diện dịch (xem packages/shared/src/schemas/verification.ts)
--   rationale    giải thích ngắn cho người rà soát; không phải kết luận pháp lý
--   confidence   độ tin cậy do LLM giám khảo tự đánh giá (nếu có)
--   retrieval    điểm RRF và nguồn (bm25 / dense) của từng rule trong retrieved_rule_ids
-- Ràng buộc legal_citation_in_retrieved (0005) vẫn ép: nhánh pháp lý muốn kết luận thì phải trích
-- đúng một rule nằm trong tập đã truy xuất.

alter table public.listings
  add column verified_at       timestamptz,
  add column verification_meta jsonb not null default '{}'::jsonb;

alter table public.verifications
  add column judge      text not null default 'rule' check (judge in ('rule', 'llm', 'heuristic')),
  add column reason     text not null default 'judged' check (reason ~ '^[a-z_]{2,40}$'),
  add column rationale  text check (rationale is null or length(rationale) <= 2000),
  add column confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  add column retrieval  jsonb not null default '[]'::jsonb;

-- Hàng đợi rà soát (G5) lọc theo claim cần người xem; thống kê theo kết luận cuối
create index if not exists claims_tenant_verdict_idx on public.claims (tenant_id, final_verdict);

-- Tìm kiếm vector cho nhánh pháp lý. SECURITY INVOKER: chạy dưới quyền app_api, vẫn chịu RLS của rules
-- (chỉ đọc rule active). Toán tử viết đầy đủ schema để không phụ thuộc search_path.
create or replace function app.match_rules(
  p_embedding  extensions.vector(384),
  p_claim_type public.claim_type,
  p_limit      integer default 20
) returns table (id uuid, distance double precision)
language sql stable as $$
  select r.id, (r.embedding operator(extensions.<=>) p_embedding)::double precision as distance
    from public.rules r
   where r.active
     and r.embedding is not null
     and p_claim_type = any (r.claim_types)
   order by r.embedding operator(extensions.<=>) p_embedding
   limit greatest(1, least(p_limit, 200))
$$;

revoke all on function app.match_rules(extensions.vector, public.claim_type, integer) from public, anon, authenticated;
grant execute on function app.match_rules(extensions.vector, public.claim_type, integer) to app_api;
