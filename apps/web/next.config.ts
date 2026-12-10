import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Monorepo: đọc thêm .env ở gốc repo (biến đã có trong môi trường được giữ nguyên)
const { combinedEnv } = loadEnvConfig(path.resolve(process.cwd(), '../..'));

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Next.js 16 (Turbopack) không tự đẩy biến từ loadEnvConfig() trong next.config.ts vào proxy/client bundle
  env: {
    NEXT_PUBLIC_SUPABASE_URL: combinedEnv.NEXT_PUBLIC_SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: combinedEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    NEXT_PUBLIC_API_URL: combinedEnv.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000',
  },
  // package nội bộ export thẳng mã TypeScript
  transpilePackages: ['@cnqt/shared'],
  // Dùng cho Docker; Vercel bỏ qua tuỳ chọn này
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  poweredByHeader: false,
};

export default withNextIntl(nextConfig);
