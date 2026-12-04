import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Monorepo: đọc thêm .env ở gốc repo (biến đã có trong môi trường được giữ nguyên)
loadEnvConfig(path.resolve(process.cwd(), '../..'));

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // package nội bộ export thẳng mã TypeScript
  transpilePackages: ['@cnqt/shared'],
  // Dùng cho Docker; Vercel bỏ qua tuỳ chọn này
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  poweredByHeader: false,
};

export default withNextIntl(nextConfig);
