import { randomBytes } from 'node:crypto';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { SignJWT } from 'jose';
import { buildApp, type AppDeps, type UsageEvent } from '../src/app';
import { createSupabaseVerifier } from '../src/auth/verifier';
import type { ApiKeyRecord, PrincipalStore, UserRecord } from '../src/auth/types';
import { loadEnv } from '../src/config/env';
import type { DB } from '../src/db/types';
import { hashApiKey } from '../src/lib/crypto';

export const JWT_SECRET = 'test-jwt-secret-with-enough-length-0123456789';
export const SUPABASE_URL = 'https://example.supabase.co';

export function testEnv(overrides: Record<string, string> = {}) {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://nobody@127.0.0.1:1/none',
    DATABASE_SSL: 'false',
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-test',
    SUPABASE_JWT_SECRET: JWT_SECRET,
    APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    ...overrides,
  });
}

/** PrincipalStore giả lập trong bộ nhớ. */
export function memoryStore(users: Record<string, UserRecord>, keys: Record<string, ApiKeyRecord>): PrincipalStore {
  const byHash = new Map(Object.entries(keys).map(([plain, rec]) => [hashApiKey(plain).toString('hex'), rec]));
  return {
    findUser: async (id) => users[id] ?? null,
    findApiKeyByHash: async (h) => byHash.get(h.toString('hex')) ?? null,
    touchApiKey: async () => {},
  };
}

export async function signUserToken(sub: string, email = 'tester@example.com', opts: { expired?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuer(`${SUPABASE_URL}/auth/v1`)
    .setAudience('authenticated')
    .setIssuedAt(now - 120)
    .setExpirationTime(opts.expired ? now - 60 : now + 3600)
    .sign(new TextEncoder().encode(JWT_SECRET));
}

/** App test: DB lười kết nối (không route nào trong test này chạm DB), không ghi usage. */
export async function testApp(
  store: PrincipalStore,
  envOverrides: Record<string, string> = {},
  extra: Pick<AppDeps, 'listingStore' | 'claimDetector' | 'listingVerifier' | 'now'> = {},
) {
  const env = testEnv(envOverrides);
  const db = new Kysely<DB>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: env.DATABASE_URL }) }),
  });
  const usage: UsageEvent[] = [];
  const app = await buildApp({
    env,
    db,
    verifier: createSupabaseVerifier(env),
    store,
    recordUsage: async (e) => {
      usage.push(e);
    },
    ...extra,
  });
  return { app, usage, close: async () => (await app.close(), await db.destroy()) };
}
