import { z } from 'zod';
import { API_SCOPES } from '../enums';

export const apiKeySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  prefix: z.string(),
  scopes: z.array(z.enum(API_SCOPES)),
  rateLimitPerMin: z.number().int(),
  monthlyQuota: z.number().int().nullable(),
  usedInPeriod: z.number().int(),
  periodStart: z.string(),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  rotatedFrom: z.uuid().nullable(),
  createdAt: z.string(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;

export const createApiKeyInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  scopes: z.array(z.enum(API_SCOPES)).min(1).default([...API_SCOPES]),
  rateLimitPerMin: z.number().int().min(1).max(10_000).default(60),
  /** null = không giới hạn theo tháng. */
  monthlyQuota: z.number().int().min(1).nullable().default(10_000),
  expiresAt: z.iso.datetime().nullable().default(null),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeyInputSchema>;

export const updateApiKeyInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    rateLimitPerMin: z.number().int().min(1).max(10_000),
    monthlyQuota: z.number().int().min(1).nullable(),
  })
  .partial();
export type UpdateApiKeyInput = z.infer<typeof updateApiKeyInputSchema>;

/** Phản hồi khi tạo/xoay key: secret chỉ trả về đúng một lần. */
export const apiKeyWithSecretSchema = z.object({
  apiKey: apiKeySchema,
  secret: z.string(),
});
export type ApiKeyWithSecret = z.infer<typeof apiKeyWithSecretSchema>;
