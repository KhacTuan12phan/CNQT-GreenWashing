import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

/** Biến để trống trong .env coi như không đặt. */
const blank = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  /** Chuỗi kết nối Postgres của Supabase (user postgres). API tự hạ quyền xuống role app_api theo từng request. */
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL: bool.default(true),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).default(10),

  SUPABASE_URL: z.url(),
  /** Khoá service_role (hoặc secret key) - chỉ dùng phía server cho Auth admin (mời thành viên). */
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  /** Legacy JWT secret (HS256). Để trống nếu project dùng JWT signing keys bất đối xứng (JWKS). */
  SUPABASE_JWT_SECRET: z.string().optional(),

  /** Origin của web app, phân tách bằng dấu phẩy (CORS + link mời). */
  WEB_ORIGIN: z.string().default('http://localhost:3000'),

  /** 32 byte mã hoá base64 - dùng AES-256-GCM cho secret webhook. Tạo bằng: openssl rand -base64 32 */
  APP_ENCRYPTION_KEY: z
    .string()
    .refine((s) => Buffer.from(s, 'base64').length === 32, 'APP_ENCRYPTION_KEY phải là 32 byte base64'),

  /** Tiền tố môi trường của API key: cnqt_live_… hoặc cnqt_test_… */
  API_KEY_ENV: z.enum(['live', 'test']).default('test'),
  /** Cho phép người dùng mới tham gia tenant demo (chỉ nên bật ở môi trường dev/demo). */
  ALLOW_DEMO_JOIN: bool.default(false),
  /** Giới hạn mặc định/phút cho người dùng dashboard (không qua API key). */
  USER_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(300),

  // Dùng từ G2 trở đi
  ML_SERVICE_URL: z.string().default('http://localhost:8000'),
  /** Token gửi kèm header x-internal-token khi gọi dịch vụ ML (khớp ML_INTERNAL_TOKEN bên services/ml). */
  ML_INTERNAL_TOKEN: blank(z.string().optional()),
  /** Thời gian chờ tối đa khi gọi dịch vụ ML (embedding); quá hạn thì nhánh pháp lý chỉ dùng BM25. */
  ML_TIMEOUT_MS: blank(z.coerce.number().int().min(200).default(8_000)),
  /** Giám khảo nhánh pháp lý: auto (LLM nếu có API key) | llm (lỗi thì dùng bộ luật dự phòng) | heuristic. */
  LEGAL_JUDGE: blank(z.enum(['auto', 'heuristic', 'llm']).default('auto')),
  ANTHROPIC_API_KEY: z.string().optional(),
  /** Model Claude dùng cho trích xuất claim / thẩm phán pháp lý. Để trống → claude-opus-5-5. */
  ANTHROPIC_MODEL: z.string().optional(),
  /** Mức effort (low|medium|high|xhigh|max) hoặc "none" để không gửi tham số effort. */
  ANTHROPIC_EFFORT: blank(z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']).default('low')),
  ANTHROPIC_TIMEOUT_MS: blank(z.coerce.number().int().min(1000).default(90_000)),
  /** Số lần SDK tự thử lại khi gặp 408/409/429/5xx/lỗi mạng. */
  ANTHROPIC_MAX_RETRIES: blank(z.coerce.number().int().min(0).max(6).default(2)),
  /** Giá $/1M token để tính chi phí khi model không có trong bảng giá tích hợp. */
  LLM_PRICE_INPUT_PER_MTOK: blank(z.coerce.number().nonnegative().optional()),
  LLM_PRICE_OUTPUT_PER_MTOK: blank(z.coerce.number().nonnegative().optional()),
  /** auto: dùng LLM nếu có ANTHROPIC_API_KEY, ngược lại heuristic. llm: bắt buộc LLM (lỗi thì fallback heuristic). */
  CLAIM_DETECTOR: blank(z.enum(['auto', 'heuristic', 'llm']).default('auto')),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Biến môi trường không hợp lệ:\n${issues}`);
  }
  return parsed.data;
}

export function webOrigins(env: Pick<Env, 'WEB_ORIGIN'>): string[] {
  return env.WEB_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
