import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';

export interface RateLimitOptions {
  userLimitPerMin: number;
}

/**
 * Giới hạn tần suất theo API key (hạn mức cấu hình trên từng key) hoặc theo người dùng/IP.
 * Chạy ở preHandler để đã có principal từ hook xác thực (onRequest).
 * Bộ đếm lưu trong bộ nhớ tiến trình; khi chạy nhiều instance cần chuyển sang store dùng chung.
 */
export const rateLimitPlugin = fp<RateLimitOptions>(
  async (app, opts) => {
    await app.register(rateLimit, {
      global: true,
      hook: 'preHandler',
      timeWindow: '1 minute',
      max: (req) => (req.principal?.kind === 'apiKey' ? req.principal.rateLimitPerMin : opts.userLimitPerMin),
      keyGenerator: (req) => {
        const p = req.principal;
        if (p?.kind === 'apiKey') return `key:${p.apiKeyId}`;
        if (p?.kind === 'user') return `user:${p.userId}`;
        return `ip:${req.ip}`;
      },
      allowList: (req) => req.url === '/health' || req.url.startsWith('/docs'),
    });
  },
  { name: 'cnqt-rate-limit', dependencies: ['cnqt-auth'] },
);
