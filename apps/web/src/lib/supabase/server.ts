import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { publicEnv } from '../env';

/** Supabase client phía server (Route Handler / Server Component), đọc-ghi cookie phiên. */
export async function getSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Gọi từ Server Component (không ghi được cookie) - proxy sẽ làm mới phiên.
        }
      },
    },
  });
}
