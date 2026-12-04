import fp from 'fastify-plugin';
import type { FastifyRequest } from 'fastify';
import { checkApiKeyRecord } from '../auth/api-key-check';
import type { Principal, PrincipalStore, RouteAuthConfig, TokenVerifier } from '../auth/types';
import { hashApiKey, parseApiKey } from '../lib/crypto';
import { Errors } from '../lib/errors';

declare module 'fastify' {
  interface FastifyRequest {
    principal: Principal | null;
  }
  interface FastifyContextConfig {
    auth?: RouteAuthConfig;
  }
}

export interface AuthPluginOptions {
  verifier: TokenVerifier;
  store: PrincipalStore;
  now?: () => Date;
}

/** Route dưới /api/ không khai báo auth thì mặc định yêu cầu người dùng đã gắn tenant (an toàn mặc định). */
const DEFAULT_API_AUTH: RouteAuthConfig = { mode: 'user', requireTenant: true };

function extractCredentials(req: FastifyRequest): { apiKey: string | null; bearer: string | null } {
  const headerKey = req.headers['x-api-key'];
  const authz = req.headers.authorization;
  const bearer = authz?.toLowerCase().startsWith('bearer ') ? authz.slice(7).trim() : null;
  if (typeof headerKey === 'string' && headerKey.length > 0) return { apiKey: headerKey.trim(), bearer: null };
  if (bearer?.startsWith('cnqt_')) return { apiKey: bearer, bearer: null };
  return { apiKey: null, bearer };
}

export const authPlugin = fp<AuthPluginOptions>(
  async (app, opts) => {
    const now = opts.now ?? (() => new Date());
    app.decorateRequest('principal', null);

    app.addHook('onRequest', async (req) => {
      const cfg: RouteAuthConfig =
        req.routeOptions.config?.auth ?? (req.url.startsWith('/api/') ? DEFAULT_API_AUTH : { mode: 'none' });
      if (cfg.mode === 'none') return;

      const { apiKey, bearer } = extractCredentials(req);

      if (apiKey) {
        if (cfg.mode === 'user') throw Errors.forbidden('Endpoint này chỉ dành cho người dùng dashboard');
        if (!parseApiKey(apiKey)) throw Errors.unauthorized('API key sai định dạng');
        const rec = await opts.store.findApiKeyByHash(hashApiKey(apiKey));
        const principal = checkApiKeyRecord(rec, now(), cfg.scopes ?? []);
        req.principal = principal;
        void opts.store.touchApiKey(principal.apiKeyId).catch((err: unknown) => req.log.warn({ err }, 'touchApiKey'));
        return;
      }

      if (bearer) {
        if (cfg.mode === 'apiKey') throw Errors.unauthorized('Endpoint này yêu cầu API key (header x-api-key)');
        const { sub, email } = await opts.verifier.verify(bearer);
        const user = await opts.store.findUser(sub);
        req.principal = {
          kind: 'user',
          userId: sub,
          email,
          tenantId: user?.tenantId ?? null,
          role: user?.role ?? null,
          isPlatformAdmin: user?.isPlatformAdmin ?? false,
        };
        if (cfg.requireTenant !== false && !user) throw Errors.tenantRequired();
        if (cfg.roles && !(user && cfg.roles.includes(user.role))) throw Errors.forbidden();
        if (cfg.platformAdmin && !user?.isPlatformAdmin) throw Errors.forbidden('Chỉ quản trị viên nền tảng');
        return;
      }

      throw Errors.unauthorized();
    });
  },
  { name: 'cnqt-auth' },
);
