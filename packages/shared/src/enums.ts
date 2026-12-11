/**
 * Các giá trị liệt kê dùng chung giữa DB (enum Postgres), API và Web.
 * Giữ đồng bộ với supabase/migrations/*_extensions_types.sql.
 */

export const TENANT_TYPES = ['marketplace', 'brand', 'regulator'] as const;
export type TenantType = (typeof TENANT_TYPES)[number];

export const MEMBER_ROLES = ['owner', 'admin', 'reviewer', 'analyst', 'viewer'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/** Vai trò được quản trị tenant (API key, webhook, thành viên). */
export const ADMIN_ROLES: readonly MemberRole[] = ['owner', 'admin'];

/** Vai trò được tạo/phân tích sản phẩm (viewer chỉ xem). */
export const WRITER_ROLES: readonly MemberRole[] = ['owner', 'admin', 'reviewer', 'analyst'];

/** 6 loại tuyên bố xanh. */
export const CLAIM_TYPES = [
  'C1_generic',
  'C2_material',
  'C3_certification',
  'C4_climate',
  'C5_end_of_life',
  'C6_collection',
] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const CLAIM_SOURCES = ['title', 'description', 'bullet', 'badge', 'composition'] as const;
export type ClaimSource = (typeof CLAIM_SOURCES)[number];

/** 3 nhánh thẩm định: (a) nhất quán thuộc tính, (b) chứng nhận, (c) neo quy tắc pháp lý. */
export const VERIFY_BRANCHES = ['attribute', 'certification', 'legal'] as const;
export type VerifyBranch = (typeof VERIFY_BRANCHES)[number];

/** "Có căn cứ" | "Có khả năng gây hiểu lầm" | "Chưa đủ thông tin". */
export const VERDICTS = ['substantiated', 'potentially_misleading', 'insufficient_info'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const JURISDICTIONS = ['EU', 'UK', 'US'] as const;
export type Jurisdiction = (typeof JURISDICTIONS)[number];

export const RULE_SOURCES = ['EU_2024_825', 'UK_CMA_GCC', 'US_FTC_GREEN_GUIDES', 'US_FTC_TEXTILE'] as const;
export type RuleSource = (typeof RULE_SOURCES)[number];

export const CERT_STATUSES = ['valid', 'expired', 'suspended', 'withdrawn', 'unknown'] as const;
export type CertStatus = (typeof CERT_STATUSES)[number];

export const JOB_STATUSES = ['queued', 'running', 'completed', 'failed', 'cancelled'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const REVIEW_DECISIONS = ['confirm', 'reject', 'escalate'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

/** Phạm vi quyền của API key. */
export const API_SCOPES = ['listings:write', 'listings:read', 'jobs:read'] as const;
export type ApiScope = (typeof API_SCOPES)[number];

/** Sự kiện webhook (gửi thật triển khai ở G5). */
export const WEBHOOK_EVENTS = [
  'listing.analyzed',
  'job.completed',
  'job.failed',
  'review.completed',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Nhóm sợi sau chuẩn hoá. */
export const FIBER_FAMILIES = ['natural', 'synthetic', 'regenerated_cellulosic', 'animal', 'other'] as const;
export type FiberFamily = (typeof FIBER_FAMILIES)[number];

/** Ngôn ngữ nội dung sản phẩm (trùng với locale của giao diện web). */
export const CONTENT_LANGUAGES = ['vi', 'en'] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];
