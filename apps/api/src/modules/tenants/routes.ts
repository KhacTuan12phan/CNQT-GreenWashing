import { sql } from 'kysely';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  ADMIN_ROLES,
  createTenantInputSchema,
  joinDemoInputSchema,
  meSchema,
  overviewSchema,
  tenantSchema,
  tenantSettingsSchema,
} from '@cnqt/shared';
import { withSystem, withTenant } from '../../db/tx';
import { audit } from '../../lib/audit';
import { requireUser, tenantCtx } from '../../lib/context';
import { Errors } from '../../lib/errors';
import { toTenantDto } from '../../lib/mappers';

const DEFAULT_SETTINGS = tenantSettingsSchema.parse({});

export const tenantRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db, env } = app.deps;

  app.get(
    '/api/v1/me',
    {
      config: { auth: { mode: 'user', requireTenant: false } },
      schema: { tags: ['account'], summary: 'Thông tin người dùng hiện tại và tenant', response: { 200: meSchema } },
    },
    async (req) => {
      const p = requireUser(req);
      let tenant = null;
      let displayName: string | null = null;
      let locale = 'vi';
      if (p.tenantId) {
        const res = await withTenant(db, { tenantId: p.tenantId, userId: p.userId }, async (trx) => {
          const t = await trx.selectFrom('tenants').selectAll().where('id', '=', p.tenantId!).executeTakeFirst();
          const u = await trx
            .selectFrom('users')
            .select(['display_name', 'locale'])
            .where('id', '=', p.userId)
            .executeTakeFirst();
          return { t, u };
        });
        tenant = res.t ? toTenantDto(res.t) : null;
        displayName = res.u?.display_name ?? null;
        locale = res.u?.locale ?? 'vi';
      }
      return {
        user: {
          id: p.userId,
          email: p.email,
          displayName,
          locale,
          role: p.role,
          isPlatformAdmin: p.isPlatformAdmin,
        },
        tenant,
        demoJoinAllowed: env.ALLOW_DEMO_JOIN,
      };
    },
  );

  app.post(
    '/api/v1/onboarding',
    {
      config: { auth: { mode: 'user', requireTenant: false } },
      schema: {
        tags: ['account'],
        summary: 'Tạo tenant mới, người dùng hiện tại trở thành owner',
        body: createTenantInputSchema,
        response: { 201: tenantSchema },
      },
    },
    async (req, reply) => {
      const p = requireUser(req);
      if (p.tenantId) throw Errors.conflict('Tài khoản đã thuộc một tenant');
      const tenant = await withSystem(db, async (trx) => {
        const t = await trx
          .insertInto('tenants')
          .values({ name: req.body.name, type: req.body.type, settings: JSON.stringify(DEFAULT_SETTINGS) })
          .returningAll()
          .executeTakeFirstOrThrow();
        await trx.insertInto('users').values({ id: p.userId, tenant_id: t.id, role: 'owner' }).execute();
        await audit(trx, req, { action: 'tenant.create', entityType: 'tenant', entityId: t.id, after: toTenantDto(t) }, t.id);
        return t;
      });
      return reply.status(201).send(toTenantDto(tenant));
    },
  );

  app.post(
    '/api/v1/onboarding/join-demo',
    {
      config: { auth: { mode: 'user', requireTenant: false } },
      schema: {
        tags: ['account'],
        summary: 'Tham gia tenant demo (chỉ khi ALLOW_DEMO_JOIN=true)',
        body: joinDemoInputSchema,
        response: { 200: tenantSchema },
      },
    },
    async (req) => {
      const p = requireUser(req);
      if (!env.ALLOW_DEMO_JOIN) throw Errors.forbidden('Tính năng tham gia tenant demo đang tắt');
      if (p.tenantId) throw Errors.conflict('Tài khoản đã thuộc một tenant');
      const tenant = await withSystem(db, async (trx) => {
        const t = await trx
          .selectFrom('tenants')
          .selectAll()
          .where('type', '=', req.body.type)
          .where(sql<boolean>`settings->>'isDemo' = 'true'`)
          .orderBy('created_at')
          .executeTakeFirst();
        if (!t) throw Errors.notFound('Tenant demo (hãy chạy pnpm db:seed)');
        await trx.insertInto('users').values({ id: p.userId, tenant_id: t.id, role: 'admin' }).execute();
        await audit(trx, req, { action: 'tenant.join_demo', entityType: 'user', entityId: p.userId, after: { role: 'admin' } }, t.id);
        return t;
      });
      return toTenantDto(tenant);
    },
  );

  app.patch(
    '/api/v1/tenant',
    {
      config: { auth: { mode: 'user', roles: ADMIN_ROLES } },
      schema: {
        tags: ['account'],
        summary: 'Cập nhật tên/cấu hình nghiệp vụ của tenant',
        body: z.object({
          name: z.string().trim().min(2).max(120).optional(),
          settings: tenantSettingsSchema.omit({ isDemo: true }).partial().optional(),
        }),
        response: { 200: tenantSchema },
      },
    },
    async (req) => {
      const ctx = tenantCtx(req);
      const t = await withTenant(db, ctx, async (trx) => {
        const before = await trx.selectFrom('tenants').selectAll().where('id', '=', ctx.tenantId).executeTakeFirstOrThrow();
        const after = await trx
          .updateTable('tenants')
          .set({
            ...(req.body.name ? { name: req.body.name } : {}),
            ...(req.body.settings
              ? { settings: sql`settings || ${JSON.stringify(req.body.settings)}::jsonb` as never }
              : {}),
          })
          .where('id', '=', ctx.tenantId)
          .returningAll()
          .executeTakeFirstOrThrow();
        await audit(trx, req, {
          action: 'tenant.update',
          entityType: 'tenant',
          entityId: ctx.tenantId,
          before: toTenantDto(before),
          after: toTenantDto(after),
        });
        return after;
      });
      return toTenantDto(t);
    },
  );

  app.get(
    '/api/v1/tenant/overview',
    {
      config: { auth: { mode: 'user' } },
      schema: { tags: ['account'], summary: 'Số liệu tổng quan tính từ DB', response: { 200: overviewSchema } },
    },
    async (req) =>
      withTenant(db, tenantCtx(req), async (trx) => {
        const count = async (table: 'listings' | 'claims' | 'reviews') =>
          Number((await trx.selectFrom(table).select((eb) => eb.fn.countAll().as('n')).executeTakeFirstOrThrow()).n);
        const activeApiKeys = Number(
          (
            await trx
              .selectFrom('api_keys')
              .select((eb) => eb.fn.countAll().as('n'))
              .where('revoked_at', 'is', null)
              .executeTakeFirstOrThrow()
          ).n,
        );
        return {
          listings: await count('listings'),
          claims: await count('claims'),
          // Số claim đã được thẩm định ba nhánh (có kết luận gộp), không phải số dòng verifications
          verifications: Number(
            (
              await trx
                .selectFrom('claims')
                .select((eb) => eb.fn.countAll().as('n'))
                .where('final_verdict', 'is not', null)
                .executeTakeFirstOrThrow()
            ).n,
          ),
          reviews: await count('reviews'),
          activeApiKeys,
        };
      }),
  );
};
