import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Kysely } from 'kysely';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { webOrigins, type Env } from './config/env';
import type { PrincipalStore, TokenVerifier } from './auth/types';
import type { DB } from './db/types';
import { authPlugin } from './plugins/auth';
import { errorsPlugin } from './plugins/errors';
import { rateLimitPlugin } from './plugins/rate-limit';
import { healthRoutes } from './modules/health/routes';
import { tenantRoutes } from './modules/tenants/routes';
import { memberRoutes } from './modules/members/routes';
import { apiKeyRoutes } from './modules/api-keys/routes';
import { webhookRoutes } from './modules/webhooks/routes';
import { listingRoutes } from './modules/listings/routes';
import { createPgListingStore, type ListingStore } from './modules/listings/store';
import { createClaimDetector, type ClaimDetector } from './modules/claims/detector';
import { createHttpEmbedder } from './modules/verification/embedder';
import { createLegalJudge } from './modules/verification/legal-judge';
import { createListingVerifier, type ListingVerifier } from './modules/verification/service';
import { createPgVerificationStore } from './modules/verification/store';

export interface UsageEvent {
  tenantId: string;
  apiKeyId: string | null;
  route: string;
  method: string;
  statusCode: number;
  latencyMs: number;
}

export interface AppDeps {
  env: Env;
  db: Kysely<DB>;
  verifier: TokenVerifier;
  store: PrincipalStore;
  supabaseAdmin?: SupabaseClient;
  /** Ghi số liệu sử dụng (p50/p95, thông lượng). Mặc định ghi vào bảng usage_metrics. */
  recordUsage?: (e: UsageEvent) => Promise<void>;
  now?: () => Date;
  /** Lưu trữ sản phẩm/claim (mặc định Postgres). */
  listingStore?: ListingStore;
  /** Bộ phát hiện claim (mặc định theo CLAIM_DETECTOR). */
  claimDetector?: ClaimDetector;
  /**
   * Bộ thẩm định ba nhánh (G3). Mặc định: bản Postgres + dịch vụ ML + LLM giám khảo theo LEGAL_JUDGE.
   * null = tắt. Khi truyền listingStore tuỳ chỉnh (test) mà không truyền listingVerifier thì thẩm định bị tắt.
   */
  listingVerifier?: ListingVerifier | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    deps: AppDeps;
  }
}

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { env } = deps;
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.LOG_LEVEL,
            redact: ['req.headers.authorization', 'req.headers["x-api-key"]'],
            ...(env.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
          },
    genReqId: (req) => {
      const h = req.headers['x-request-id'];
      return typeof h === 'string' && REQUEST_ID_RE.test(h) ? h : randomUUID();
    },
    trustProxy: true,
    bodyLimit: 5 * 1024 * 1024,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorate('deps', deps);

  app.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id);
  });

  await app.register(errorsPlugin);
  await app.register(cors, {
    origin: webOrigins(env),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type', 'x-api-key', 'x-request-id'],
    exposedHeaders: ['x-request-id'],
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'CNQT_Greenwashing API',
        version: '0.1.0',
        description:
          'API phát hiện, thẩm định và chấm điểm rủi ro tẩy xanh. Hệ thống chỉ XẾP HẠNG/GỢI Ý để con người rà soát, ' +
          'không đưa ra kết luận pháp lý.',
      },
      components: {
        securitySchemes: {
          apiKey: { type: 'apiKey', in: 'header', name: 'x-api-key' },
          bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT (Supabase Auth)' },
        },
      },
      security: [{ bearer: [] }],
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  await app.register(authPlugin, { verifier: deps.verifier, store: deps.store, now: deps.now });
  await app.register(rateLimitPlugin, { userLimitPerMin: env.USER_RATE_LIMIT_PER_MIN });

  // Số liệu sử dụng cho trang metrics (ghi bất đồng bộ, không làm chậm response)
  const recordUsage =
    deps.recordUsage ??
    (async (e: UsageEvent) => {
      await deps.db
        .insertInto('usage_metrics')
        .values({
          tenant_id: e.tenantId,
          api_key_id: e.apiKeyId,
          route: e.route,
          method: e.method,
          status_code: e.statusCode,
          latency_ms: e.latencyMs,
        })
        .execute();
    });
  app.addHook('onResponse', async (req, reply) => {
    const p = req.principal;
    if (!p?.tenantId || !req.url.startsWith('/api/')) return;
    void recordUsage({
      tenantId: p.tenantId,
      apiKeyId: p.kind === 'apiKey' ? p.apiKeyId : null,
      route: req.routeOptions.url ?? req.url,
      method: req.method,
      statusCode: reply.statusCode,
      latencyMs: Math.round(reply.elapsedTime),
    }).catch((err: unknown) => req.log.warn({ err }, 'recordUsage failed'));
  });

  await app.register(healthRoutes);
  await app.register(tenantRoutes);
  await app.register(memberRoutes);
  await app.register(apiKeyRoutes);
  await app.register(webhookRoutes);
  const listingStore = deps.listingStore ?? createPgListingStore(deps.db);
  const listingVerifier =
    deps.listingVerifier !== undefined
      ? deps.listingVerifier
      : deps.listingStore
        ? null
        : createListingVerifier({
            store: createPgVerificationStore(deps.db, listingStore),
            judge: createLegalJudge(env),
            embedder: createHttpEmbedder(env),
            now: deps.now,
          });
  await app.register(listingRoutes, {
    store: listingStore,
    detector: deps.claimDetector ?? createClaimDetector(env),
    verifier: listingVerifier,
  });

  return app;
}
