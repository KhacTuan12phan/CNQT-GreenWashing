import { sql } from 'kysely';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  ADMIN_ROLES,
  inviteMemberInputSchema,
  memberSchema,
  updateMemberRoleInputSchema,
  type Member,
  type MemberRole,
} from '@cnqt/shared';
import { webOrigins } from '../../config/env';
import { withSystem, withTenant } from '../../db/tx';
import { audit } from '../../lib/audit';
import { requireUser, tenantCtx } from '../../lib/context';
import { AppError, Errors } from '../../lib/errors';

interface MemberRow {
  id: string;
  role: MemberRole;
  display_name: string | null;
  created_at: Date;
  email: string | null;
}

const toMember = (r: MemberRow): Member => ({
  id: r.id,
  email: r.email,
  displayName: r.display_name,
  role: r.role,
  createdAt: r.created_at.toISOString(),
});

const idParams = z.object({ id: z.uuid() });

export const memberRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db, env } = app.deps;

  /** Email nằm trong auth.users (schema của Supabase) nên đọc bằng quyền hệ thống, lọc chặt theo tenant của người gọi. */
  async function listMembers(tenantId: string, onlyId?: string): Promise<MemberRow[]> {
    const res = await sql<MemberRow>`
      select u.id, u.role, u.display_name, u.created_at, au.email
        from public.users u
        join auth.users au on au.id = u.id
       where u.tenant_id = ${tenantId}
         ${onlyId ? sql`and u.id = ${onlyId}` : sql``}
       order by u.created_at`.execute(db);
    return res.rows;
  }

  app.get(
    '/api/v1/members',
    {
      config: { auth: { mode: 'user', roles: ADMIN_ROLES } },
      schema: { tags: ['members'], summary: 'Danh sách thành viên tenant', response: { 200: z.array(memberSchema) } },
    },
    async (req) => (await listMembers(tenantCtx(req).tenantId)).map(toMember),
  );

  app.post(
    '/api/v1/members/invite',
    {
      config: { auth: { mode: 'user', roles: ADMIN_ROLES } },
      schema: {
        tags: ['members'],
        summary: 'Mời thành viên qua email (Supabase gửi magic link)',
        body: inviteMemberInputSchema,
        response: { 201: memberSchema },
      },
    },
    async (req, reply) => {
      const ctx = tenantCtx(req);
      const admin = app.deps.supabaseAdmin;
      if (!admin) throw new AppError(503, 'AUTH_ADMIN_UNAVAILABLE', 'Chưa cấu hình Supabase admin client');

      const email = req.body.email.toLowerCase();
      let authUserId: string | null = null;
      const invited = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${webOrigins(env)[0]}/auth/callback`,
      });
      if (invited.data.user) {
        authUserId = invited.data.user.id;
      } else {
        // Người dùng đã có tài khoản Auth → gắn trực tiếp nếu họ chưa thuộc tenant nào
        const existing = await sql<{ id: string }>`select id from auth.users where lower(email) = ${email}`.execute(db);
        authUserId = existing.rows[0]?.id ?? null;
        if (!authUserId) throw Errors.badRequest(`Không mời được: ${invited.error?.message ?? 'lỗi không xác định'}`);
      }

      await withSystem(db, async (trx) => {
        const already = await trx.selectFrom('users').select('tenant_id').where('id', '=', authUserId!).executeTakeFirst();
        if (already) throw Errors.conflict('Người dùng này đã thuộc một tenant');
        await trx.insertInto('users').values({ id: authUserId!, tenant_id: ctx.tenantId, role: req.body.role }).execute();
        await audit(trx, req, {
          action: 'member.invite',
          entityType: 'user',
          entityId: authUserId,
          after: { role: req.body.role },
        });
      });
      const [row] = await listMembers(ctx.tenantId, authUserId);
      return reply.status(201).send(toMember(row!));
    },
  );

  app.patch(
    '/api/v1/members/:id',
    {
      config: { auth: { mode: 'user', roles: ADMIN_ROLES } },
      schema: {
        tags: ['members'],
        summary: 'Đổi vai trò thành viên',
        params: idParams,
        body: updateMemberRoleInputSchema,
        response: { 200: memberSchema },
      },
    },
    async (req) => {
      const me = requireUser(req);
      const ctx = tenantCtx(req);
      const newRole = req.body.role;
      if (req.params.id === me.userId) throw Errors.badRequest('Không thể tự đổi vai trò của chính mình');

      await withTenant(db, ctx, async (trx) => {
        const target = await trx.selectFrom('users').select(['id', 'role']).where('id', '=', req.params.id).executeTakeFirst();
        if (!target) throw Errors.notFound('Thành viên');
        if ((target.role === 'owner' || newRole === 'owner') && me.role !== 'owner') {
          throw Errors.forbidden('Chỉ owner được cấp hoặc thu hồi vai trò owner');
        }
        if (target.role === 'owner' && newRole !== 'owner') {
          const owners = await trx.selectFrom('users').select('id').where('role', '=', 'owner').execute();
          if (owners.length <= 1) throw Errors.badRequest('Tenant phải còn ít nhất một owner');
        }
        await trx.updateTable('users').set({ role: newRole }).where('id', '=', target.id).execute();
        await audit(trx, req, {
          action: 'member.role_change',
          entityType: 'user',
          entityId: target.id,
          before: { role: target.role },
          after: { role: newRole },
        });
      });
      const [row] = await listMembers(ctx.tenantId, req.params.id);
      return toMember(row!);
    },
  );

  app.delete(
    '/api/v1/members/:id',
    {
      config: { auth: { mode: 'user', roles: ADMIN_ROLES } },
      schema: {
        tags: ['members'],
        summary: 'Gỡ thành viên khỏi tenant (không xoá tài khoản Auth)',
        params: idParams,
        response: { 200: z.object({ ok: z.literal(true) }) },
      },
    },
    async (req) => {
      const me = requireUser(req);
      if (req.params.id === me.userId) throw Errors.badRequest('Không thể tự gỡ chính mình');
      await withTenant(db, tenantCtx(req), async (trx) => {
        const target = await trx.selectFrom('users').select(['id', 'role']).where('id', '=', req.params.id).executeTakeFirst();
        if (!target) throw Errors.notFound('Thành viên');
        if (target.role === 'owner') {
          if (me.role !== 'owner') throw Errors.forbidden('Chỉ owner được gỡ owner khác');
          const owners = await trx.selectFrom('users').select('id').where('role', '=', 'owner').execute();
          if (owners.length <= 1) throw Errors.badRequest('Tenant phải còn ít nhất một owner');
        }
        await trx.deleteFrom('users').where('id', '=', target.id).execute();
        await audit(trx, req, { action: 'member.remove', entityType: 'user', entityId: target.id, before: { role: target.role } });
      });
      return { ok: true as const };
    },
  );
};
