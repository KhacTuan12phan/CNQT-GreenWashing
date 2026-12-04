import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  ADMIN_ROLES,
  createWebhookInputSchema,
  updateWebhookInputSchema,
  webhookSchema,
  webhookWithSecretSchema,
} from '@cnqt/shared';
import { withTenant } from '../../db/tx';
import { audit } from '../../lib/audit';
import { tenantCtx } from '../../lib/context';
import { encryptSecret, generateWebhookSecret } from '../../lib/crypto';
import { Errors } from '../../lib/errors';
import { toWebhookDto } from '../../lib/mappers';

const idParams = z.object({ id: z.uuid() });
const adminOnly = { auth: { mode: 'user' as const, roles: ADMIN_ROLES } };

export const webhookRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db, env } = app.deps;

  app.get(
    '/api/v1/webhooks',
    {
      config: adminOnly,
      schema: { tags: ['webhooks'], summary: 'Danh sách webhook', response: { 200: z.array(webhookSchema) } },
    },
    async (req) =>
      withTenant(db, tenantCtx(req), async (trx) =>
        (await trx.selectFrom('webhooks').selectAll().orderBy('created_at', 'desc').execute()).map(toWebhookDto),
      ),
  );

  app.post(
    '/api/v1/webhooks',
    {
      config: adminOnly,
      schema: {
        tags: ['webhooks'],
        summary: 'Đăng ký webhook (secret ký HMAC chỉ hiển thị một lần)',
        body: createWebhookInputSchema,
        response: { 201: webhookWithSecretSchema },
      },
    },
    async (req, reply) => {
      const ctx = tenantCtx(req);
      const secret = generateWebhookSecret();
      const row = await withTenant(db, ctx, async (trx) => {
        const w = await trx
          .insertInto('webhooks')
          .values({
            tenant_id: ctx.tenantId,
            url: req.body.url,
            events: req.body.events,
            secret_enc: encryptSecret(secret, env.APP_ENCRYPTION_KEY),
            created_by: ctx.userId ?? null,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await audit(trx, req, { action: 'webhook.create', entityType: 'webhook', entityId: w.id, after: toWebhookDto(w) });
        return w;
      });
      return reply.status(201).send({ webhook: toWebhookDto(row), secret });
    },
  );

  app.patch(
    '/api/v1/webhooks/:id',
    {
      config: adminOnly,
      schema: {
        tags: ['webhooks'],
        summary: 'Cập nhật webhook',
        params: idParams,
        body: updateWebhookInputSchema,
        response: { 200: webhookSchema },
      },
    },
    async (req) =>
      withTenant(db, tenantCtx(req), async (trx) => {
        const before = await trx.selectFrom('webhooks').selectAll().where('id', '=', req.params.id).executeTakeFirst();
        if (!before) throw Errors.notFound('Webhook');
        const after = await trx
          .updateTable('webhooks')
          .set({
            ...(req.body.url !== undefined ? { url: req.body.url } : {}),
            ...(req.body.events !== undefined ? { events: req.body.events } : {}),
            ...(req.body.active !== undefined ? { active: req.body.active } : {}),
          })
          .where('id', '=', req.params.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await audit(trx, req, {
          action: 'webhook.update',
          entityType: 'webhook',
          entityId: after.id,
          before: toWebhookDto(before),
          after: toWebhookDto(after),
        });
        return toWebhookDto(after);
      }),
  );

  app.post(
    '/api/v1/webhooks/:id/rotate-secret',
    {
      config: adminOnly,
      schema: {
        tags: ['webhooks'],
        summary: 'Tạo secret ký mới cho webhook',
        params: idParams,
        response: { 200: webhookWithSecretSchema },
      },
    },
    async (req) => {
      const secret = generateWebhookSecret();
      const w = await withTenant(db, tenantCtx(req), async (trx) => {
        const row = await trx
          .updateTable('webhooks')
          .set({ secret_enc: encryptSecret(secret, env.APP_ENCRYPTION_KEY) })
          .where('id', '=', req.params.id)
          .returningAll()
          .executeTakeFirst();
        if (!row) throw Errors.notFound('Webhook');
        await audit(trx, req, { action: 'webhook.rotate_secret', entityType: 'webhook', entityId: row.id });
        return row;
      });
      return { webhook: toWebhookDto(w), secret };
    },
  );

  app.delete(
    '/api/v1/webhooks/:id',
    {
      config: adminOnly,
      schema: {
        tags: ['webhooks'],
        summary: 'Xoá webhook',
        params: idParams,
        response: { 200: z.object({ ok: z.literal(true) }) },
      },
    },
    async (req) => {
      await withTenant(db, tenantCtx(req), async (trx) => {
        const row = await trx.deleteFrom('webhooks').where('id', '=', req.params.id).returningAll().executeTakeFirst();
        if (!row) throw Errors.notFound('Webhook');
        await audit(trx, req, { action: 'webhook.delete', entityType: 'webhook', entityId: row.id, before: toWebhookDto(row) });
      });
      return { ok: true as const };
    },
  );
};
