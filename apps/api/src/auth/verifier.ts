import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { Env } from '../config/env';
import { Errors } from '../lib/errors';
import type { TokenVerifier } from './types';

/**
 * Xác minh JWT do Supabase Auth cấp.
 *  - Có SUPABASE_JWT_SECRET → HS256 (legacy JWT secret).
 *  - Không có → JWKS bất đối xứng tại <SUPABASE_URL>/auth/v1/.well-known/jwks.json.
 */
export function createSupabaseVerifier(env: Pick<Env, 'SUPABASE_URL' | 'SUPABASE_JWT_SECRET'>): TokenVerifier {
  const issuer = `${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;
  const secret = env.SUPABASE_JWT_SECRET ? new TextEncoder().encode(env.SUPABASE_JWT_SECRET) : null;
  const jwks = secret ? null : createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

  return {
    async verify(token: string) {
      let payload: JWTPayload;
      try {
        const res = secret
          ? await jwtVerify(token, secret, { issuer, audience: 'authenticated' })
          : await jwtVerify(token, jwks!, { issuer, audience: 'authenticated' });
        payload = res.payload;
      } catch {
        throw Errors.unauthorized('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
      }
      if (!payload.sub) throw Errors.unauthorized('Token thiếu sub');
      const email = typeof payload['email'] === 'string' ? (payload['email'] as string) : null;
      return { sub: payload.sub, email };
    },
  };
}
