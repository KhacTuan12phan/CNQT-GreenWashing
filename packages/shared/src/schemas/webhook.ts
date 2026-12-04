import { z } from 'zod';
import { WEBHOOK_EVENTS } from '../enums';

export const webhookSchema = z.object({
  id: z.uuid(),
  url: z.url(),
  events: z.array(z.enum(WEBHOOK_EVENTS)),
  active: z.boolean(),
  createdAt: z.string(),
});
export type Webhook = z.infer<typeof webhookSchema>;

export const createWebhookInputSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
});
export type CreateWebhookInput = z.infer<typeof createWebhookInputSchema>;

export const updateWebhookInputSchema = z
  .object({
    url: z.url({ protocol: /^https?$/ }),
    events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
    active: z.boolean(),
  })
  .partial();

export const webhookWithSecretSchema = z.object({
  webhook: webhookSchema,
  /** Secret ký HMAC-SHA256, chỉ trả về một lần. */
  secret: z.string(),
});
