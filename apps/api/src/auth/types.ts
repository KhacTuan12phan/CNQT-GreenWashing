import type { ApiScope, MemberRole } from '@cnqt/shared';

export interface UserPrincipal {
  kind: 'user';
  userId: string;
  email: string | null;
  tenantId: string | null;
  role: MemberRole | null;
  isPlatformAdmin: boolean;
}

export interface ApiKeyPrincipal {
  kind: 'apiKey';
  apiKeyId: string;
  tenantId: string;
  prefix: string;
  scopes: ApiScope[];
  rateLimitPerMin: number;
}

export type Principal = UserPrincipal | ApiKeyPrincipal;

/** Kiểu xác thực route chấp nhận. */
export type AuthMode = 'none' | 'user' | 'apiKey' | 'any';

/** Cấu hình xác thực khai báo trên từng route qua `config.auth`. */
export interface RouteAuthConfig {
  mode: AuthMode;
  /** Mặc định true: route cần principal đã gắn tenant. */
  requireTenant?: boolean;
  /** Chỉ áp dụng cho người dùng dashboard. */
  roles?: readonly MemberRole[];
  /** Chỉ áp dụng cho API key. */
  scopes?: readonly ApiScope[];
  platformAdmin?: boolean;
}

/** Kết quả tra API key (dùng để tách lớp DB khỏi plugin auth, dễ test). */
export interface ApiKeyRecord {
  id: string;
  tenantId: string;
  prefix: string;
  scopes: string[];
  rateLimitPerMin: number;
  monthlyQuota: number | null;
  usedInPeriod: number;
  periodStart: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export interface UserRecord {
  tenantId: string;
  role: MemberRole;
  isPlatformAdmin: boolean;
}

/** Nguồn dữ liệu cho plugin auth; bản thật đọc DB, bản test là giả lập. */
export interface PrincipalStore {
  findUser(userId: string): Promise<UserRecord | null>;
  findApiKeyByHash(hash: Buffer): Promise<ApiKeyRecord | null>;
  touchApiKey(id: string): Promise<void>;
}

/** Xác minh access token của Supabase Auth. */
export interface TokenVerifier {
  verify(token: string): Promise<{ sub: string; email: string | null }>;
}
