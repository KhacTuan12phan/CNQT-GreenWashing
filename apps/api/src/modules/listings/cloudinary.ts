import { createHash } from 'node:crypto';
import type { Env } from '../../config/env';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function cloudinaryConfig(env: Env): CloudinaryConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim();
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
}

/**
 * Chữ ký upload của Cloudinary: SHA-1 của các tham số (trừ file, cloud_name, resource_type, api_key)
 * sắp xếp theo tên, nối dạng k=v bằng '&', cộng api_secret ở cuối.
 */
export function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== '' && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(toSign + apiSecret).digest('hex');
}

export function tenantFolder(tenantId: string, kind: 'product' | 'certificate'): string {
  return `cnqt/${tenantId}/${kind}`;
}

export function createUploadSignature(cfg: CloudinaryConfig, tenantId: string, kind: 'product' | 'certificate', now: Date) {
  const timestamp = Math.floor(now.getTime() / 1000);
  const folder = tenantFolder(tenantId, kind);
  const params = { folder, timestamp };
  return {
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    timestamp,
    folder,
    signature: signCloudinaryParams(params, cfg.apiSecret),
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`,
  };
}

/**
 * Kiểm tra ảnh client báo đã upload thật sự nằm trong thư mục của tenant trên đúng cloud của hệ thống
 * (không chấp nhận URL tuỳ ý).
 */
export function isTenantAsset(cfg: CloudinaryConfig, tenantId: string, publicId: string, secureUrl: string): boolean {
  if (!publicId.startsWith(`cnqt/${tenantId}/`) || publicId.includes('..')) return false;
  let u: URL;
  try {
    u = new URL(secureUrl);
  } catch {
    return false;
  }
  return (
    u.protocol === 'https:' &&
    u.hostname === 'res.cloudinary.com' &&
    u.pathname.startsWith(`/${cfg.cloudName}/image/upload/`) &&
    u.pathname.includes(`/${publicId}`)
  );
}
