import type { FastifyRequest } from 'fastify';
import type { ApiKeyPrincipal, UserPrincipal } from '../auth/types';
import type { TenantContext } from '../db/tx';
import { Errors } from './errors';

export function requireUser(req: FastifyRequest): UserPrincipal {
  const p = req.principal;
  if (!p || p.kind !== 'user') throw Errors.unauthorized();
  return p;
}

export function requireApiKey(req: FastifyRequest): ApiKeyPrincipal {
  const p = req.principal;
  if (!p || p.kind !== 'apiKey') throw Errors.unauthorized();
  return p;
}

/** Ngữ cảnh tenant để chạy withTenant(); ném lỗi nếu principal chưa có tenant. */
export function tenantCtx(req: FastifyRequest): TenantContext {
  const p = req.principal;
  if (!p) throw Errors.unauthorized();
  if (!p.tenantId) throw Errors.tenantRequired();
  return { tenantId: p.tenantId, userId: p.kind === 'user' ? p.userId : null };
}
