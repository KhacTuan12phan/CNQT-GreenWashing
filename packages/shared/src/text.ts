/**
 * Fold chuỗi về chữ thường, bỏ dấu (kể cả đ/Đ), thay gạch nối/gạch dưới bằng khoảng trắng,
 * GIỮ NGUYÊN độ dài (theo đơn vị UTF-16) để vị trí khớp trên chuỗi fold dùng được cho chuỗi gốc.
 * Ký tự không fold được về đúng 1 ký tự sẽ thành khoảng trắng.
 */
export function foldKeepLength(s: string): string {
  let out = '';
  for (const ch of s) {
    let f = ch
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();
    if (f === '-' || f === '_' || f === '‐' || f === '‑' || f === '–') f = ' ';
    if (f.length !== ch.length) f = ' '.repeat(ch.length);
    out += f;
  }
  return out;
}

/** Fold + gộp khoảng trắng (không giữ độ dài) — dùng để so khớp từ điển. */
export function foldText(s: string): string {
  return foldKeepLength(s).replace(/\s+/g, ' ').trim();
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Regex khớp nguyên cụm (ranh giới không phải chữ/số) trên chuỗi đã fold. Nhóm 1 là cụm khớp.
 * Khoảng trắng trong mẫu khớp được 1+ khoảng trắng.
 */
export function phraseRegExp(patterns: readonly string[], flags = ''): RegExp {
  const alts = [...patterns]
    .sort((a, b) => b.length - a.length)
    .map((p) => escapeRegExp(p).replace(/ /g, '\\s+'));
  return new RegExp(`(?<![a-z0-9])(${alts.join('|')})(?![a-z0-9])`, flags);
}
