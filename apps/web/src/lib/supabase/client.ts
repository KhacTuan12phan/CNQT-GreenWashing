'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '../env';

let client: SupabaseClient | null = null;

/** Supabase client phía trình duyệt — CHỈ dùng cho Auth; dữ liệu nghiệp vụ đi qua Fastify API. */
export function getSupabaseBrowser(): SupabaseClient {
  client ??= createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey);
  return client;
}
