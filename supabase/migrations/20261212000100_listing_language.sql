-- Sản phẩm song ngữ VI/EN.
--   listings.language     : ngôn ngữ gốc của title/description/bullets/badges.
--   listings.translations : bản dịch sang ngôn ngữ còn lại, {"en": {"title", "description", "bullets", "badges"}}.
--   claims.language       : claim được phát hiện trên bản ngôn ngữ nào (span tính trên bản đó).
-- Web hiển thị theo locale của URL: có bản dịch thì dùng, không thì dùng ngôn ngữ gốc.

alter table public.listings
  add column language text not null default 'en',
  add column translations jsonb not null default '{}'::jsonb;

alter table public.listings
  add constraint listings_language_check check (language in ('vi', 'en')),
  add constraint listings_translations_object check (
    jsonb_typeof(translations) = 'object'
    and not (translations ? language)
    and (translations - 'vi' - 'en') = '{}'::jsonb
  );

-- Dữ liệu cũ: có ký tự tiếng Việt trong tiêu đề hoặc mô tả → vi
update public.listings
set language = 'vi'
where (title || ' ' || description) ~* '[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]';

alter table public.claims
  add column language text not null default 'en';

alter table public.claims
  add constraint claims_language_check check (language in ('vi', 'en'));

update public.claims c
set language = l.language
from public.listings l
where l.id = c.listing_id and c.language <> l.language;

create index claims_listing_language_idx on public.claims (listing_id, language);
