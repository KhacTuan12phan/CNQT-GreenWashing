import { describe, expect, it } from 'vitest';
import { isTenantAsset, signCloudinaryParams } from '../src/modules/listings/cloudinary';

describe('Cloudinary signature', () => {
  it('matches the example from the Cloudinary documentation', () => {
    // https://cloudinary.com/documentation/authentication_signatures
    const sig = signCloudinaryParams(
      { eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: 1315060510 },
      'abcd',
    );
    expect(sig).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('checks that an asset belongs to the tenant folder', () => {
    const cfg = { cloudName: 'c1', apiKey: 'k', apiSecret: 's' };
    const t = '22222222-2222-4222-8222-222222222222';
    const pid = `cnqt/${t}/product/x`;
    expect(isTenantAsset(cfg, t, pid, `https://res.cloudinary.com/c1/image/upload/v123/${pid}.png`)).toBe(true);
    expect(isTenantAsset(cfg, t, pid, `http://res.cloudinary.com/c1/image/upload/v123/${pid}.png`)).toBe(false);
    expect(isTenantAsset(cfg, t, pid, `https://res.cloudinary.com/other/image/upload/v123/${pid}.png`)).toBe(false);
    expect(isTenantAsset(cfg, t, `cnqt/${t}/../x`, `https://res.cloudinary.com/c1/image/upload/cnqt/${t}/../x`)).toBe(false);
    expect(isTenantAsset(cfg, t, pid, 'not a url')).toBe(false);
  });
});
