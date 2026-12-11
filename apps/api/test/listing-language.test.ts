import { detectContentLanguage, localizeListing } from '@cnqt/shared';
import { describe, expect, it } from 'vitest';
import { createClaimDetector } from '../src/modules/claims/detector';
import { analyzeListing, normalizeListingInput } from '../src/modules/listings/service';
import { testEnv } from './helpers';
import { memoryListingStore } from './memory-listing-store';

const ctx = { tenantId: '00000000-0000-4000-8000-0000000000c1', userId: null };
const actor = { tenantId: ctx.tenantId, requestId: 'test' };
const detector = createClaimDetector(testEnv({ CLAIM_DETECTOR: 'heuristic' }));

const BASE = {
  bullets: [],
  badges: [],
  composition: '100% polyester',
  certifications: [],
  imageUrls: [],
  currency: 'EUR',
};

describe('ngôn ngữ sản phẩm', () => {
  it('tự nhận diện ngôn ngữ gốc khi không ghi rõ', () => {
    expect(detectContentLanguage('Áo thun thân thiện môi trường')).toBe('vi');
    expect(detectContentLanguage('Eco-friendly everyday tee')).toBe('en');
    expect(
      normalizeListingInput({ ...BASE, title: 'Áo khoác trung hoà carbon', description: '' }).language,
    ).toBe('vi');
  });

  it('bỏ bản dịch trùng ngôn ngữ gốc', () => {
    const n = normalizeListingInput({
      ...BASE,
      language: 'en',
      title: 'Eco tee',
      description: '',
      translations: { en: { title: 'x', description: '', bullets: [], badges: [] } },
    });
    expect(n.translations).toEqual({});
  });

  it('phân tích từng bản ngôn ngữ; hiển thị theo locale, thiếu bản dịch thì dùng bản gốc', async () => {
    const mem = memoryListingStore();
    const { detail } = await analyzeListing({ store: mem.store, detector }, ctx, actor, {
      ...BASE,
      language: 'en',
      title: 'Eco-friendly Everyday Tee',
      description: 'Carbon neutral shipping.',
      translations: {
        vi: {
          title: 'Áo thun thân thiện môi trường',
          description: 'Giao hàng trung hoà carbon.',
          bullets: [],
          badges: [],
        },
      },
    });
    expect(detail.language).toBe('en');
    expect(detail.languages).toEqual(['en', 'vi']);
    expect(detail.claims.some((c) => c.language === 'en')).toBe(true);
    expect(detail.claims.some((c) => c.language === 'vi')).toBe(true);

    const vi = localizeListing(detail, 'vi');
    expect(vi).toMatchObject({ language: 'vi', fallback: false, title: 'Áo thun thân thiện môi trường' });
    expect(vi.claims.every((c) => c.language === 'vi')).toBe(true);
    // span khớp đúng văn bản của bản tiếng Việt
    const titleClaim = vi.claims.find((c) => c.source === 'title')!;
    expect(vi.title.slice(titleClaim.spanStart, titleClaim.spanEnd)).toBe(titleClaim.text);

    const list = await mem.store.list(ctx, { limit: 10, offset: 0, lang: 'vi' });
    expect(list.items[0]).toMatchObject({
      displayLanguage: 'vi',
      title: 'Áo thun thân thiện môi trường',
      claimCount: vi.claims.length,
    });

    const { detail: only } = await analyzeListing({ store: mem.store, detector }, ctx, actor, {
      ...BASE,
      title: 'Áo khoác trung hoà carbon',
      description: '',
    });
    expect(localizeListing(only, 'en')).toMatchObject({
      language: 'vi',
      fallback: true,
      title: 'Áo khoác trung hoà carbon',
    });
  });
});
