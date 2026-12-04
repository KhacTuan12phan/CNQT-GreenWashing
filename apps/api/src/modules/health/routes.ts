import { sql } from 'kysely';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/health',
    {
      config: { auth: { mode: 'none' } },
      schema: {
        tags: ['system'],
        summary: 'Kiểm tra sức khoẻ dịch vụ',
        response: { 200: z.object({ ok: z.boolean(), db: z.boolean(), version: z.string() }) },
      },
    },
    async () => {
      let db = false;
      try {
        await sql`select 1`.execute(app.deps.db);
        db = true;
      } catch {
        db = false;
      }
      return { ok: true, db, version: process.env.npm_package_version ?? '0.1.0' };
    },
  );
};
