import { describe, expect, it } from 'vitest';
import { createApiKeyInputSchema, listingInputSchema, inviteMemberInputSchema } from '../src';

describe('listingInputSchema', () => {
  it('điền giá trị mặc định và chuẩn hoá tiền tệ', () => {
    const parsed = listingInputSchema.parse({ title: 'Eco tee', currency: 'usd' });
    expect(parsed.currency).toBe('USD');
    expect(parsed.bullets).toEqual([]);
    expect(parsed.certifications).toEqual([]);
    expect(parsed.description).toBe('');
  });

  it('từ chối tiêu đề rỗng và giá âm', () => {
    expect(listingInputSchema.safeParse({ title: '' }).success).toBe(false);
    expect(listingInputSchema.safeParse({ title: 'x', price: -1 }).success).toBe(false);
  });
});

describe('createApiKeyInputSchema', () => {
  it('mặc định đủ scope và hạn mức', () => {
    const parsed = createApiKeyInputSchema.parse({ name: 'prod' });
    expect(parsed.scopes.length).toBeGreaterThan(0);
    expect(parsed.rateLimitPerMin).toBe(60);
  });
  it('không cho scope lạ', () => {
    expect(createApiKeyInputSchema.safeParse({ name: 'x', scopes: ['admin:all'] }).success).toBe(false);
  });
});

describe('inviteMemberInputSchema', () => {
  it('không cho mời với vai trò owner', () => {
    expect(inviteMemberInputSchema.safeParse({ email: 'a@b.co', role: 'owner' }).success).toBe(false);
    expect(inviteMemberInputSchema.safeParse({ email: 'a@b.co', role: 'reviewer' }).success).toBe(true);
  });
});
