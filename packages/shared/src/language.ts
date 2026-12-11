import { CONTENT_LANGUAGES, type ContentLanguage } from './enums';

/** Ký tự chỉ có trong tiếng Việt (nguyên âm có dấu, đ). */
const VI_CHARS =
  /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/giu;

/**
 * Nhận diện thô ngôn ngữ của một đoạn văn: đủ nhiều ký tự tiếng Việt → vi, còn lại → en.
 * Chỉ dùng khi người gửi không ghi rõ `language`.
 */
export function detectContentLanguage(...texts: (string | null | undefined)[]): ContentLanguage {
  const text = texts.filter(Boolean).join(' ');
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const vi = text.match(VI_CHARS)?.length ?? 0;
  return letters > 0 && vi >= Math.max(2, letters * 0.03) ? 'vi' : 'en';
}

export function isContentLanguage(v: unknown): v is ContentLanguage {
  return typeof v === 'string' && (CONTENT_LANGUAGES as readonly string[]).includes(v);
}

/** Ngôn ngữ hiển thị: đúng locale nếu sản phẩm có bản đó, ngược lại dùng ngôn ngữ gốc. */
export function displayLanguage(
  listing: { language: ContentLanguage; languages: readonly ContentLanguage[] },
  locale: string,
): ContentLanguage {
  return isContentLanguage(locale) && listing.languages.includes(locale) ? locale : listing.language;
}
