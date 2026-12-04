import { sql } from 'kysely';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  ADMIN_ROLES,
  API_SCOPES,
  apiKeySchema,
  apiKeyWithSecretSchema,
  createApiKeyInputSchema,
  updateApiKeyInputSchema,
} from '@cnqt/shared';
import { withTenant } from '../../db/tx';
import { audit } from '../../lib/audit';
import { tenantCtx } from '../../lib/context';
import { generateApiKey } from '../../lib/crypto';
import { Errors } from '../../lib/errors';
import { toApiKeyDto } from '../../lib/mappers';

const idParams = z.object({ id: z.uuid() });
const adminOnly = { auth: { mode: 'user' as const, roles: ADMIN_ROLES } };

export const apiKeyRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db, env } = app.deps;

  app.get(
    '/api/v1/api-keys',
    {
      config: adminOnly,
      schema: { tags: ['api-keys'], summary: 'Danh sách API key của tenant', response: { 200: z.array(apiKeySchema) } },
    },
    async (req) =>
      withTenant(db, tenantCtx(req), async (trx) =>
        (await trx.selectFrom('api_keys').selectAll().orderBy('created_at', 'desc').execute()).map(toApiKeyDto),
      ),
  );

  app.post(
    '/api/v1/api-keys',
    {
      config: adminOnly,
      schema: {
        tags: ['api-keys'],
        summary: 'Tạo API key (secret chỉ hiển thị một lần)',
        body: createApiKeyInputSchema,
        response: { 201: apiKeyWithSecretSchema },
      },
    },
    async (req, reply) => {
      const ctx = tenantCtx(req);
      const gen = generateApiKey(env.API_KEY_ENV);
      const row = await withTenant(db, ctx, async (trx) => {
        const k = await trx
          .insertInto('api_keys')
          .values({
            tenant_id: ctx.tenantId,
            name: req.body.name,
            prefix: gen.prefix,
            key_hash: gen.hash,
            scopes: req.body.scopes,
            rate_limit_per_min: req.body.rateLimitPerMin,
            monthly_quota: req.body.monthlyQuota,
            expires_at: req.body.expiresAt,
            created_by: ctx.userId ?? null,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await audit(trx, req, { action: 'api_key.create', entityType: 'api_key', entityId: k.id, after: toApiKeyDto(k) });
        return k;
      });
      return reply.status(201).send({ apiKey: toApiKeyDto(row), secret: gen.key });
    },
  );

  app.patch(
    '/api/v1/api-keys/:id',
    {
      config: adminOnly,
      schema: {
        tags: ['api-keys'],
        summary: 'Đổi tên / hạn mức của API key',
        params: idParams,
        body: updateApiKeyInputSchema,
        response: { 200: apiKeySchema },
      },
    },
    async (req) =>
      withTenant(db, tenantCtx(req), async (trx) => {
        const before = await trx.selectFrom('api_keys').selectAll().where('id', '=', req.params.id).executeTakeFirst();
        if (!before) throw Errors.notFound('API key');
        if (before.revoked_at) throw Errors.conflict('API key đã bị thu hồi');
        const b = req.body;
        const after = await trx
          .updateTable('api_keys')
          .set({
            ...(b.name !== undefined ? { name: b.name } : {}),
            ...(b.rateLimitPerMin !== undefined ? { rate_limit_per_min: b.rateLimitPerMin } : {}),
            ...(b.monthlyQuota !== undefined ? { monthly_quota: b.monthlyQuota } : {}),
          })
          .where('id', '=', req.params.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await audit(trx, req, {
          action: 'api_key.update',
          entityType: 'api_key',
          entityId: after.id,
          before: toApiKeyDto(before),
          after: toApiKeyDto(after),
        });
        return toApiKeyDto(after);
      }),
  );

  app.post(
    '/api/v1/api-keys/:id/rotate',
    {
      config: adminOnly,
      schema: {
        tags: ['api-keys'],
        summary: 'Xoay API key: thu hồi key cũ, tạo key mới cùng cấu hình',
        params: idParams,
        response: { 201: apiKeyWithSecretSchema },
      },
    },
    async (req, reply) => {
      const ctx = tenantCtx(req);
      const gen = generateApiKey(env.API_KEY_ENV);
      const row = await withTenant(db, ctx, async (trx) => {
        const old = await trx
          .selectFrom('api_keys')
          .selectAll()
          .where('id', '=', req.params.id)
          .forUpdate()
          .executeTakeFirst();
        if (!old) throw Errors.notFound('API key');
        if (old.revoked_at) throw Errors.conflict('API key đã bị thu hồi, không thể xoay');
        await trx.updateTable('api_keys').set({ revoked_at: sql`now()` }).where('id', '=', old.id).execute();
        const k = await trx
          .insertInto('api_keys')
          .values({
            tenant_id: ctx.tenantId,
            name: old.name,
            prefix: gen.prefix,
            key_hash: gen.hash,
            scopes: old.scopes,
            rate_limit_per_min: old.rate_limit_per_min,
            monthly_quota: old.monthly_quota,
            used_in_period: old.used_in_period,
            period_start: old.period_start,
            expires_at: old.expires_at,
            rotated_from: old.id,
            created_by: ctx.userId ?? null,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await audit(trx, req, {
          action: 'api_key.rotate',
          entityType: 'api_key',
          entityId: k.id,
          before: { id: old.id, prefix: old.prefix },
          after: toApiKeyDto(k),
        });
        return k;
      });
      return reply.status(201).send({ apiKey: toApiKeyDto(row), secret: gen.key });
    },
  );

  app.delete(
    '/api/v1/api-keys/:id',
    {
      config: adminOnly,
      schema: {
        tags: ['api-keys'],
        summary: 'Thu hồi API key',
        params: idParams,
        response: { 200: apiKeySchema },
      },
    },
    async (req) =>
      withTenant(db, tenantCtx(req), async (trx) => {
        const k = await trx
          .updateTable('api_keys')
          .set({ revoked_at: sql`coalesce(revoked_at, now())` })
          .where('id', '=', req.params.id)
          .returningAll()
          .executeTakeFirst();
        if (!k) throw Errors.notFound('API key');
        await audit(trx, req, { action: 'api_key.revoke', entityType: 'api_key', entityId: k.id });
        return toApiKeyDto(k);
      }),
  );

  app.get(
    '/api/v1/whoami',
    {
      config: { auth: { mode: 'any' } },
      schema: {
        tags: ['api-keys'],
        summary: 'Kiểm tra thông tin xác thực (API key hoặc phiên đăng nhập)',
        security: [{ apiKey: [] }, { bearer: [] }],
        response: {
          200: z.object({
            kind: z.enum(['user', 'apiKey']),
            tenantId: z.uuid().nullable(),
            apiKeyPrefix: z.string().nullable(),
            scopes: z.array(z.enum(API_SCOPES)),
            role: z.string().nullable(),
          }),
        },
      },
    },
    async (req) => {
      const p = req.principal!;
      return p.kind === 'apiKey'
        ? { kind: p.kind, tenantId: p.tenantId, apiKeyPrefix: p.prefix, scopes: p.scopes, role: null }
        : { kind: p.kind, tenantId: p.tenantId, apiKeyPrefix: null, scopes: [], role: p.role };
    },
  );
};
