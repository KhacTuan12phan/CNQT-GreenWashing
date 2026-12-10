'use client';

import type { Me } from '@cnqt/shared';
import { LeafIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { brandName, initials } from '@/lib/claim-insights';
import { useOverview } from '@/lib/queries';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { cn, formatNumber } from '@/lib/utils';
import { LocaleSwitcher } from './locale-switcher';

type NavKey = 'dashboard' | 'analyze' | 'listings' | 'members' | 'tenant';

interface NavItem {
  key: NavKey;
  href: string;
  adminOnly?: boolean;
}

const PRIMARY_ITEMS: NavItem[] = [
  { key: 'dashboard', href: '/dashboard' },
  { key: 'analyze', href: '/analyze' },
  { key: 'listings', href: '/listings' },
];

const SETTINGS_ITEMS: NavItem[] = [
  { key: 'members', href: '/settings/members', adminOnly: true },
  { key: 'tenant', href: '/settings/tenant', adminOnly: true },
];

export function AppSidebar({ me }: { me: Me }) {
  const t = useTranslations('nav');
  const tc = useTranslations('common');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const overview = useOverview();
  const isAdmin = me.user.role === 'owner' || me.user.role === 'admin';
  const settings = SETTINGS_ITEMS.filter((i) => !i.adminOnly || isAdmin);
  const accountName = me.tenant?.name ?? me.user.displayName ?? me.user.email ?? '';

  // Số đếm bên phải mục menu: Phân tích = số tuyên bố xanh, Sản phẩm = số sản phẩm
  const counts: Partial<Record<NavKey, number>> = {
    analyze: overview.data?.claims,
    listings: overview.data?.listings,
  };

  async function signOut() {
    await getSupabaseBrowser().auth.signOut();
    router.replace('/login');
  }

  const renderItem = (item: NavItem) => {
    const active = pathname === item.href || pathname.startsWith(item.href + '/');
    const count = counts[item.key];
    return (
      <li key={item.key}>
        <Link
          href={item.href}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex h-10 items-center justify-between gap-3 border-l-2 px-3 transition-colors',
            'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-highlight',
            active
              ? 'border-highlight bg-side-active font-medium text-white'
              : 'border-transparent hover:bg-side-active hover:text-white',
          )}
        >
          <span className="truncate">{t(item.key)}</span>
          {count !== undefined && (
            <span className="text-xs font-normal tabular-nums text-side-dim">
              {formatNumber(count, locale)}
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <aside className="w-full shrink-0 bg-ink text-sm text-side-text lg:w-[232px]">
      <div className="flex flex-col gap-9 px-4 pt-7 pb-5 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
        <Link href="/dashboard" className="block px-3">
          <span className="flex items-center gap-2">
            <LeafIcon className="size-5 shrink-0 text-highlight" strokeWidth={1.8} aria-hidden />
            <span className="font-semibold tracking-[0.02em] text-paper">CNQT</span>
          </span>
          <span className="mt-1 block font-serif text-[15px] italic text-muted-2">{tc('auditTagline')}</span>
        </Link>

        <nav aria-label={tc('appName')}>
          <ul>{PRIMARY_ITEMS.map(renderItem)}</ul>
          {settings.length > 0 && (
            <>
              <div className="px-3 pt-6 pb-2 text-xs text-side-dim">{t('settings')}</div>
              <ul>{settings.map(renderItem)}</ul>
            </>
          )}
        </nav>

        <div className="mt-auto flex flex-col gap-4">
          <div className="flex items-center gap-3 border-t border-side-border px-1 pt-5">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-paper text-xs font-semibold text-ink"
              aria-hidden
            >
              {initials(brandName(accountName))}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-paper">{accountName}</div>
              {me.user.email && <div className="truncate text-[11px] text-muted-2">{me.user.email}</div>}
            </div>
          </div>
          <div className="flex items-center justify-between px-1">
            <LocaleSwitcher variant="sidebar" />
            <button
              type="button"
              onClick={signOut}
              className="cursor-pointer text-[13px] text-side-text transition-colors hover:text-white"
            >
              {tc('signOut')}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
