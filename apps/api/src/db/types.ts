/**
 * Kiểu Kysely cho schema DB (viết tay theo supabase/migrations; có thể sinh lại bằng kysely-codegen).
 * Quy ước node-postgres: numeric → string, bytea → Buffer, timestamptz/date → Date.
 */
import type { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';
import type {
  CertStatus,
  ClaimSource,
  ClaimType,
  ContentLanguage,
  FiberFamily,
  JobStatus,
  Jurisdiction,
  ListingTranslations,
  MemberRole,
  ReviewDecision,
  RuleSource,
  TenantType,
  Verdict,
  VerifyBranch,
} from '@cnqt/shared';

type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type CreatedAt = ColumnType<Date, Date | string | undefined, never>;
type Numeric = ColumnType<string, number | string, number | string>;
type NumericNull = ColumnType<string | null, number | string | null | undefined, number | string | null>;
type Json<T = unknown> = ColumnType<T, T | string, T | string>;
type JsonGen<T = unknown> = ColumnType<T, T | string | undefined, T | string>;
type Uuid = Generated<string>;

export interface TenantsTable {
  id: Uuid;
  name: string;
  type: TenantType;
  plan: Generated<string>;
  settings: JsonGen<Record<string, unknown>>;
  created_at: CreatedAt;
  updated_at: Timestamp;
}

export interface UsersTable {
  id: string;
  tenant_id: string;
  role: Generated<MemberRole>;
  display_name: string | null;
  locale: Generated<string>;
  is_platform_admin: Generated<boolean>;
  created_at: CreatedAt;
  updated_at: Timestamp;
}

export interface ApiKeysTable {
  id: Uuid;
  tenant_id: string;
  name: string;
  prefix: string;
  key_hash: Buffer;
  scopes: Generated<string[]>;
  rate_limit_per_min: Generated<number>;
  monthly_quota: number | null;
  used_in_period: Generated<number>;
  period_start: ColumnType<Date, Date | string | undefined, Date | string>;
  expires_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  last_used_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  revoked_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  rotated_from: string | null;
  created_by: string | null;
  created_at: CreatedAt;
}

export interface WebhooksTable {
  id: Uuid;
  tenant_id: string;
  url: string;
  events: string[];
  secret_enc: Buffer;
  active: Generated<boolean>;
  created_by: string | null;
  created_at: CreatedAt;
  updated_at: Timestamp;
}

export interface WebhookDeliveriesTable {
  id: Uuid;
  tenant_id: string;
  webhook_id: string;
  event: string;
  payload: Json;
  status_code: number | null;
  attempt: Generated<number>;
  next_retry_at: Date | null;
  delivered_at: Date | null;
  error: string | null;
  created_at: CreatedAt;
}

export interface SellersTable {
  id: Uuid;
  tenant_id: string;
  external_id: string;
  name: string;
  annual_turnover: NumericNull;
  currency: Generated<string>;
  created_at: CreatedAt;
}

export interface BatchJobsTable {
  id: Uuid;
  tenant_id: string;
  status: Generated<JobStatus>;
  total: Generated<number>;
  processed: Generated<number>;
  failed: Generated<number>;
  source_path: string | null;
  error: string | null;
  created_by: string | null;
  api_key_id: string | null;
  created_at: CreatedAt;
  finished_at: Date | null;
}

export interface ListingsTable {
  id: Uuid;
  tenant_id: string;
  seller_id: string | null;
  batch_job_id: string | null;
  external_id: string | null;
  language: Generated<ContentLanguage>;
  translations: JsonGen<ListingTranslations>;
  title: string;
  description: Generated<string>;
  bullets: Generated<string[]>;
  badges: Generated<string[]>;
  composition_raw: Generated<string>;
  price: NumericNull;
  currency: Generated<string>;
  brand: string | null;
  category: string | null;
  review_count: number | null;
  est_revenue: NumericNull;
  status: Generated<JobStatus>;
  input_hash: Buffer | null;
  gt_label: boolean | null;
  gt_source: string | null;
  is_synthetic: Generated<boolean>;
  analysis_meta: JsonGen<Record<string, unknown>>;
  analyzed_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  verified_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  verification_meta: JsonGen<Record<string, unknown>>;
  created_at: CreatedAt;
  updated_at: Timestamp;
}

export interface ListingAssetsTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  kind: 'product' | 'certificate';
  cloudinary_public_id: string;
  secure_url: string;
  width: number | null;
  height: number | null;
  created_at: CreatedAt;
}

export interface FiberComponentsTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  ord: number;
  raw_token: string;
  fiber: string;
  family: FiberFamily;
  is_recycled: Generated<boolean>;
  is_organic: Generated<boolean>;
  share_pct: NumericNull;
  bamboo_marketing: Generated<boolean>;
  created_at: CreatedAt;
}

export interface ClaimsTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  type: ClaimType;
  source: ClaimSource;
  source_index: number | null;
  text: string;
  span_start: number | null;
  span_end: number | null;
  specificity: NumericNull;
  target_fiber: string | null;
  claimed_share_pct: NumericNull;
  detector: 'llm' | 'heuristic';
  confidence: NumericNull;
  final_verdict: Verdict | null;
  needs_review: Generated<boolean>;
  target_qualifier: 'recycled' | 'organic' | null;
  share_implied: Generated<boolean>;
  cues: Generated<string[]>;
  rationale: string | null;
  llm_call_id: string | null;
  language: Generated<ContentLanguage>;
  created_at: CreatedAt;
}

export interface RulesTable {
  id: Uuid;
  rule_code: string;
  source: RuleSource;
  jurisdiction: Jurisdiction;
  article_ref: string;
  title: string;
  body: string;
  is_paraphrase: Generated<boolean>;
  claim_types: Generated<ClaimType[]>;
  source_url: string | null;
  version: Generated<number>;
  effective_from: Date | string | null;
  active: Generated<boolean>;
  /** pgvector trả về chuỗi dạng '[0.1,0.2,…]' */
  embedding: string | null;
  embedding_model: string | null;
  tsv: ColumnType<string, never, never>;
  created_at: CreatedAt;
  updated_at: Timestamp;
}

export interface CertificationSchemesTable {
  id: Uuid;
  code: string;
  name: string;
  aliases: Generated<string[]>;
  covers: Generated<string[]>;
  owner_org: string | null;
  registry_url: string | null;
  notes: string | null;
  created_at: CreatedAt;
}

export interface CertificationsTable {
  id: Uuid;
  tenant_id: string | null;
  scheme_id: string;
  license_no: string;
  holder_name: string;
  scope: string | null;
  status: Generated<CertStatus>;
  valid_from: Date | string | null;
  valid_to: Date | string | null;
  is_demo: Generated<boolean>;
  created_at: CreatedAt;
  updated_at: Timestamp;
}

export interface ListingCertificationsTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  claim_id: string | null;
  raw_label: string;
  license_no_raw: string | null;
  scheme_id: string | null;
  certification_id: string | null;
  created_at: CreatedAt;
}

export interface LlmCallsTable {
  id: Uuid;
  tenant_id: string | null;
  purpose: string;
  model: string;
  prompt_hash: Buffer;
  schema_name: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  cost_usd: NumericNull;
  status: 'ok' | 'error' | 'refused' | 'invalid_output';
  retries: Generated<number>;
  error: string | null;
  response: Json | null;
  created_at: CreatedAt;
}

export interface VerificationsTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  claim_id: string | null;
  branch: VerifyBranch;
  verdict: Verdict;
  evidence: JsonGen<Record<string, unknown>>;
  rule_id: string | null;
  retrieved_rule_ids: Generated<string[]>;
  citation_valid: boolean | null;
  delta_f: NumericNull;
  tau: NumericNull;
  llm_call_id: string | null;
  judge: Generated<'rule' | 'llm' | 'heuristic'>;
  reason: Generated<string>;
  rationale: string | null;
  confidence: NumericNull;
  /** [{ id, score, via: ['bm25' | 'dense'] }] theo thứ tự retrieved_rule_ids */
  retrieval: JsonGen<unknown[]>;
  created_at: CreatedAt;
}

export interface RiskScoresTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  p_hat: Numeric;
  p_raw: NumericNull;
  calibration: string | null;
  model_version: string;
  base_value: NumericNull;
  shap_values: JsonGen<unknown[]>;
  features: JsonGen<Record<string, unknown>>;
  created_at: CreatedAt;
}

export interface ReviewsTable {
  id: Uuid;
  tenant_id: string;
  listing_id: string;
  claim_id: string | null;
  reviewer_id: string | null;
  decision: ReviewDecision;
  note: string | null;
  explanation_rating: number | null;
  mode: Generated<'manual' | 'tool'>;
  started_at: Date | string | null;
  finished_at: Date | string | null;
  duration_ms: ColumnType<number | null, never, never>;
  created_at: CreatedAt;
}

export interface AuditLogsTable {
  id: ColumnType<string, never, never>;
  tenant_id: string | null;
  actor_user_id: string | null;
  actor_api_key_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: Json | null;
  after: Json | null;
  request_id: string | null;
  /** Do trigger tính */
  prev_hash: ColumnType<Buffer | null, never, never>;
  hash: ColumnType<Buffer, never, never>;
  created_at: CreatedAt;
}

export interface UsageMetricsTable {
  id: ColumnType<string, never, never>;
  tenant_id: string | null;
  api_key_id: string | null;
  route: string;
  method: string;
  status_code: number;
  latency_ms: number;
  items: Generated<number>;
  created_at: CreatedAt;
}

export interface SurveyResponsesTable {
  id: Uuid;
  tenant_id: string;
  user_id: string | null;
  instrument: Generated<'SUS'>;
  answers: number[];
  sus_score: ColumnType<string, never, never>;
  created_at: CreatedAt;
}

export interface FinancialScenariosTable {
  id: Uuid;
  tenant_id: string;
  kind: 'hedonic' | 'ec_curve' | 'epe' | 'roi_npv';
  params: JsonGen<Record<string, unknown>>;
  results: Json | null;
  data_snapshot: Json | null;
  created_by: string | null;
  created_at: CreatedAt;
}

export interface DB {
  tenants: TenantsTable;
  users: UsersTable;
  api_keys: ApiKeysTable;
  webhooks: WebhooksTable;
  webhook_deliveries: WebhookDeliveriesTable;
  sellers: SellersTable;
  batch_jobs: BatchJobsTable;
  listings: ListingsTable;
  listing_assets: ListingAssetsTable;
  fiber_components: FiberComponentsTable;
  claims: ClaimsTable;
  rules: RulesTable;
  certification_schemes: CertificationSchemesTable;
  certifications: CertificationsTable;
  listing_certifications: ListingCertificationsTable;
  llm_calls: LlmCallsTable;
  verifications: VerificationsTable;
  risk_scores: RiskScoresTable;
  reviews: ReviewsTable;
  audit_logs: AuditLogsTable;
  usage_metrics: UsageMetricsTable;
  survey_responses: SurveyResponsesTable;
  financial_scenarios: FinancialScenariosTable;
}

export type TenantRow = Selectable<TenantsTable>;
export type UserRow = Selectable<UsersTable>;
export type ApiKeyRow = Selectable<ApiKeysTable>;
export type NewApiKey = Insertable<ApiKeysTable>;
export type ApiKeyUpdate = Updateable<ApiKeysTable>;
export type WebhookRow = Selectable<WebhooksTable>;
export type ListingRow = Selectable<ListingsTable>;
export type ClaimRow = Selectable<ClaimsTable>;
export type FiberComponentRow = Selectable<FiberComponentsTable>;
export type ListingAssetRow = Selectable<ListingAssetsTable>;
export type ListingCertificationRow = Selectable<ListingCertificationsTable>;
export type VerificationRow = Selectable<VerificationsTable>;
export type RuleRow = Selectable<RulesTable>;
