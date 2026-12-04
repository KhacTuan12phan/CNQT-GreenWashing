import type { FastifyRequest } from 'fastify';
import type { Trx } from '../db/tx';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

export interface AuditActor {
  tenantId: string | null;
  actorUserId?: string | null;
  actorApiKeyId?: string | null;
  requestId?: string | null;
}

/** Ghi một dòng audit log trong transaction hiện tại (hash chain do trigger DB tính). */
export async function writeAudit(trx: Trx, actor: AuditActor, entry: AuditEntry): Promise<void> {
  await trx
    .insertInto('audit_logs')
    .values({
      tenant_id: actor.tenantId,
      actor_user_id: actor.actorUserId ?? null,
      actor_api_key_id: actor.actorApiKeyId ?? null,
      request_id: actor.requestId ?? null,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      before: entry.before === undefined ? null : JSON.stringify(entry.before),
      after: entry.after === undefined ? null : JSON.stringify(entry.after),
    })
    .execute();
}

/** Lấy thông tin người thực hiện từ request. */
export function actorFromRequest(req: FastifyRequest, tenantIdOverride?: string): AuditActor {
  const p = req.principal;
  return {
    tenantId: tenantIdOverride ?? p?.tenantId ?? null,
    actorUserId: p?.kind === 'user' ? p.userId : null,
    actorApiKeyId: p?.kind === 'apiKey' ? p.apiKeyId : null,
    requestId: req.id,
  };
}

export async function audit(trx: Trx, req: FastifyRequest, entry: AuditEntry, tenantIdOverride?: string) {
  await writeAudit(trx, actorFromRequest(req, tenantIdOverride), entry);
}
