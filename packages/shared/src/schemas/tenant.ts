import { z } from 'zod';
import { CONTENT_LANGUAGES, JURISDICTIONS, MEMBER_ROLES, TENANT_TYPES } from '../enums';

/** Tham số nghiệp vụ mặc định cấu hình theo tenant. */
export const tenantSettingsSchema = z.object({
  /** Ngưỡng Δf cho nhánh (a) nhất quán thuộc tính, đơn vị điểm phần trăm. */
  tau: z.number().min(0).max(100).default(3),
  /** Tỉ lệ chi phí c_FN/c_FP mặc định. */
  costRatio: z.number().positive().default(5),
  /** Hệ số λ cho EPE. */
  lambda: z.number().min(0).max(1).default(0.05),
  /** Số rule truy xuất top-k cho nhánh pháp lý. */
  topK: z.number().int().min(1).max(20).default(5),
  /** Khu vực pháp lý dùng cho nhánh (c); top-k được truy xuất riêng cho từng khu vực. */
  jurisdictions: z.array(z.enum(JURISDICTIONS)).min(1).default([...JURISDICTIONS]),
  isDemo: z.boolean().optional(),
});
export type TenantSettings = z.infer<typeof tenantSettingsSchema>;

export const tenantSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  type: z.enum(TENANT_TYPES),
  plan: z.string(),
  settings: tenantSettingsSchema.partial(),
  createdAt: z.string(),
});
export type Tenant = z.infer<typeof tenantSchema>;

export const createTenantInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(TENANT_TYPES),
});
export type CreateTenantInput = z.infer<typeof createTenantInputSchema>;

export const joinDemoInputSchema = z.object({
  type: z.enum(TENANT_TYPES),
});

export const meSchema = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.string().nullable(),
    displayName: z.string().nullable(),
    locale: z.string(),
    role: z.enum(MEMBER_ROLES).nullable(),
    isPlatformAdmin: z.boolean(),
  }),
  tenant: tenantSchema.nullable(),
  demoJoinAllowed: z.boolean(),
});
export type Me = z.infer<typeof meSchema>;

export const memberSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  role: z.enum(MEMBER_ROLES),
  createdAt: z.string(),
});
export type Member = z.infer<typeof memberSchema>;

export const inviteMemberInputSchema = z.object({
  email: z.email(),
  role: z.enum(MEMBER_ROLES).exclude(['owner']),
});
export type InviteMemberInput = z.infer<typeof inviteMemberInputSchema>;

export const updateMemberRoleInputSchema = z.object({
  role: z.enum(MEMBER_ROLES),
});

/** Đếm claim theo ngôn ngữ hiển thị (mỗi sản phẩm: bản đúng `lang` nếu có, không thì bản gốc). */
export const overviewQuerySchema = z.object({ lang: z.enum(CONTENT_LANGUAGES).optional() });

export const overviewSchema = z.object({
  listings: z.number().int(),
  claims: z.number().int(),
  /** Số claim đã thẩm định ba nhánh (có kết luận gộp). */
  verifications: z.number().int(),
  reviews: z.number().int(),
  activeApiKeys: z.number().int(),
});
export type Overview = z.infer<typeof overviewSchema>;
