-- G2 · 0009 - Bổ sung cột cho phát hiện/phân loại claim và siêu dữ liệu phân tích
--
-- claims:
--   target_qualifier  thuộc tính môi trường được claim gắn cho sợi (recycled / organic), null nếu không có
--   share_implied     true khi claim KHÔNG ghi % nhưng ngụ ý toàn bộ sản phẩm (vd "Recycled Polyester Jacket");
--                     khi đó claimed_share_pct = 100 theo cách hiểu của người tiêu dùng (FTC 16 CFR 260.3(c), 260.13)
--   cues              từ khoá/cụm từ đã kích hoạt phát hiện (giải thích được, phục vụ người rà soát)
--   rationale         lý do ngắn do bộ phát hiện đưa ra (LLM) - không phải kết luận pháp lý
--   llm_call_id       lệnh gọi LLM đã sinh ra claim (nếu có)
-- listings:
--   analysis_meta     bộ phát hiện đã dùng, model, lý do fallback, phiên bản parser, thời gian xử lý
--   analyzed_at       thời điểm phân tích gần nhất

alter table public.claims
  add column target_qualifier text check (target_qualifier is null or target_qualifier in ('recycled', 'organic')),
  add column share_implied    boolean not null default false,
  add column cues             text[] not null default '{}',
  add column rationale        text check (rationale is null or length(rationale) <= 1000),
  add column llm_call_id      uuid references public.llm_calls (id) on delete set null;

alter table public.listings
  add column analysis_meta jsonb not null default '{}'::jsonb,
  add column analyzed_at   timestamptz;
