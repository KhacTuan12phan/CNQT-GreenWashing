import { detectContentLanguage, parseFiberComposition } from '@cnqt/shared';
import { describe, expect, it } from 'vitest';
import { generateSampleListing, type SampleListing } from './sample-listing';

describe('generateSampleListing', () => {
  it('lần sau luôn khác lần trước (loại sản phẩm, thương hiệu, nội dung)', () => {
    let prev: SampleListing | null = null;
    for (let i = 0; i < 200; i++) {
      const s = generateSampleListing(prev?.signature);
      if (prev) {
        expect(s.signature.kind).not.toBe(prev.signature.kind);
        expect(s.signature.brand).not.toBe(prev.signature.brand);
        expect(s.signature.colour).not.toBe(prev.signature.colour);
        expect(s.text.en.title).not.toBe(prev.text.en.title);
        expect(s.text.vi.description).not.toBe(prev.text.vi.description);
      }
      prev = s;
    }
  });

  it('đủ đa dạng qua nhiều lần sinh', () => {
    const runs = Array.from({ length: 60 }, () => generateSampleListing());
    expect(new Set(runs.map((r) => r.signature.kind)).size).toBeGreaterThanOrEqual(10);
    expect(new Set(runs.map((r) => r.composition)).size).toBeGreaterThanOrEqual(25);
    expect(new Set(runs.flatMap((r) => r.signature.scenarios)).size).toBeGreaterThanOrEqual(8);
  });

  it('có cả bản tiếng Việt và tiếng Anh, thành phần sợi đọc được và tổng 100%', () => {
    for (let i = 0; i < 50; i++) {
      const s = generateSampleListing();
      expect(detectContentLanguage(s.text.vi.title, s.text.vi.description)).toBe('vi');
      expect(detectContentLanguage(s.text.en.title, s.text.en.description)).toBe('en');
      const parsed = parseFiberComposition(s.composition);
      expect(parsed.warnings.filter((w) => w.code !== 'bamboo_unqualified')).toEqual([]);
      expect(parsed.totals[0]?.total).toBe(100);
    }
  });
});
