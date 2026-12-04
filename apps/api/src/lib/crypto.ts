import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/* ----------------------------------------------------------------------------
 * API key
 * Định dạng: cnqt_<env>_<prefix 8 ký tự>_<secret 32 ký tự base62>
 *  - prefix: lưu thô để hiển thị/nhận diện
 *  - toàn bộ key: lưu SHA-256. Key có ~190 bit entropy nên không cần hàm băm chậm (bcrypt/argon2).
 * ------------------------------------------------------------------------- */

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const API_KEY_RE = /^cnqt_(live|test)_([0-9A-Za-z]{8})_([0-9A-Za-z]{32})$/;

function randomBase62(length: number): string {
  // Lấy mẫu loại bỏ (rejection sampling) để phân phối đều
  const out: string[] = [];
  while (out.length < length) {
    const buf = randomBytes(length * 2);
    for (const b of buf) {
      if (b < 248) out.push(BASE62[b % 62]!);
      if (out.length === length) break;
    }
  }
  return out.join('');
}

export interface GeneratedApiKey {
  key: string;
  prefix: string;
  hash: Buffer;
}

export function generateApiKey(env: 'live' | 'test'): GeneratedApiKey {
  const prefixId = randomBase62(8);
  const secret = randomBase62(32);
  const key = `cnqt_${env}_${prefixId}_${secret}`;
  return { key, prefix: `cnqt_${env}_${prefixId}`, hash: hashApiKey(key) };
}

export function parseApiKey(key: string): { env: 'live' | 'test'; prefix: string } | null {
  const m = API_KEY_RE.exec(key.trim());
  if (!m) return null;
  return { env: m[1] as 'live' | 'test', prefix: `cnqt_${m[1]}_${m[2]}` };
}

export function hashApiKey(key: string): Buffer {
  return createHash('sha256').update(key.trim(), 'utf8').digest();
}

export function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ----------------------------------------------------------------------------
 * Mã hoá secret webhook (AES-256-GCM). Bố cục: iv(12) | tag(16) | ciphertext
 * ------------------------------------------------------------------------- */

export function encryptSecret(plain: string, keyB64: string): Buffer {
  const key = Buffer.from(keyB64, 'base64');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]);
}

export function decryptSecret(blob: Buffer, keyB64: string): string {
  const key = Buffer.from(keyB64, 'base64');
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const ct = blob.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBase62(40)}`;
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}
