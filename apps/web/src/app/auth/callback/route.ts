import { NextResponse, type NextRequest } from 'next/server';
import { routing } from '@/i18n/routing';
import { getSupabaseServer } from '@/lib/supabase/server';

/** Đích của magic link: đổi ?code= lấy phiên (PKCE) rồi chuyển vào ứng dụng. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = searchParams.get('next');
  const locale = searchParams.get('locale') ?? routing.defaultLocale;
  // Chỉ cho phép chuyển hướng nội bộ để tránh open redirect
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : `/${locale}/dashboard`;

  if (code) {
    const supabase = await getSupabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${safeNext}`);
  }
  return NextResponse.redirect(`${origin}/${locale}/login?error=callback`);
}
