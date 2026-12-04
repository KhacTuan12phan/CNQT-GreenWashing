import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  generateApiKey,
  generateWebhookSecret,
  hashApiKey,
  parseApiKey,
} from '../src/lib/crypto';
import { signWebhook, verifyWebhookSignature } from '../src/lib/webhook-signature';

describe('API key', () => {
  it('sinh đúng định dạng, prefix khớp và hash ổn định', () => {
    const k = generateApiKey('test');
    expect(k.key).toMatch(/^cnqt_test_[0-9A-Za-z]{8}_[0-9A-Za-z]{32}$/);
    expect(k.key.startsWith(k.prefix + '_')).toBe(true);
    expect(parseApiKey(k.key)).toEqual({ env: 'test', prefix: k.prefix });
    expect(hashApiKey(k.key).equals(k.hash)).toBe(true);
    expect(k.hash.length).toBe(32);
  });

  it('mỗi lần sinh là khác nhau', () => {
    const keys = new Set(Array.from({ length: 200 }, () => generateApiKey('live').key));
    expect(keys.size).toBe(200);
  });

  it('từ chối chuỗi sai định dạng', () => {
    expect(parseApiKey('cnqt_prod_abcdefgh_' + 'a'.repeat(32))).toBeNull();
    expect(parseApiKey('cnqt_live_abc_' + 'a'.repeat(32))).toBeNull();
    expect(parseApiKey('sk-ant-whatever')).toBeNull();
  });
});

describe('Mã hoá secret webhook (AES-256-GCM)', () => {
  const key = randomBytes(32).toString('base64');

  it('mã hoá rồi giải mã ra đúng bản gốc', () => {
    const s = generateWebhookSecret();
    const blob = encryptSecret(s, key);
    expect(blob.includes(Buffer.from(s))).toBe(false);
    expect(decryptSecret(blob, key)).toBe(s);
  });

  it('phát hiện dữ liệu bị sửa', () => {
    const blob = encryptSecret('whsec_x', key);
    blob[blob.length - 1] = blob[blob.length - 1]! ^ 0xff;
    expect(() => decryptSecret(blob, key)).toThrow();
  });

  it('sai khoá thì không giải mã được', () => {
    const blob = encryptSecret('whsec_x', key);
    expect(() => decryptSecret(blob, randomBytes(32).toString('base64'))).toThrow();
  });
});

describe('Chữ ký webhook', () => {
  const secret = 'whsec_test';
  const body = JSON.stringify({ event: 'job.completed', id: 1 });

  it('ký và xác minh hợp lệ', () => {
    const header = signWebhook(secret, body, 1_700_000_000);
    expect(verifyWebhookSignature(secret, body, header, 1_700_000_100)).toBe(true);
  });

  it('từ chối body bị sửa, sai secret, hoặc quá hạn', () => {
    const header = signWebhook(secret, body, 1_700_000_000);
    expect(verifyWebhookSignature(secret, body + ' ', header, 1_700_000_000)).toBe(false);
    expect(verifyWebhookSignature('whsec_other', body, header, 1_700_000_000)).toBe(false);
    expect(verifyWebhookSignature(secret, body, header, 1_700_000_000 + 301)).toBe(false);
  });
});
