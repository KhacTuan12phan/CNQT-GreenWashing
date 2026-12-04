import { createServerClient } from '@supabase/ssr';
import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { publicEnv } from './lib/env';

const intl = createIntlMiddleware(routing);

/** Trang không cần đăng nhập (không tính tiền tố locale). */
const PUBLIC_PATHS = ['/login'];

/**
 * Proxy (Next 16, trước đây là middleware):
 *  1) next-intl xử lý tiền tố locale /vi, /en
 *  2) làm mới phiên Supabase trong cookie
 *  3) chưa đăng nhập → chuyển về /{locale}/login
 */
export async function proxy(request: NextRequest) {
  const response = intl(request);

  // next-intl đang chuyển hướng (vd / → /vi) thì trả luôn
  if (response.headers.get('location')) return response;

  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const isAuthed = Boolean(data?.claims?.sub);

  const [, maybeLocale, ...rest] = request.nextUrl.pathname.split('/');
  const locale = routing.locales.includes(maybeLocale as never) ? maybeLocale! : routing.defaultLocale;
  const path = '/' + rest.join('/');

  if (!isAuthed && !PUBLIC_PATHS.includes(path)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/login`;
    url.search = '';
    return NextResponse.redirect(url);
  }
  if (isAuthed && path === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/dashboard`;
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Bỏ qua API route, route xác thực, file tĩnh và tài nguyên Next
  matcher: ['/((?!api|auth|_next|_vercel|.*\\..*).*)'],
};
