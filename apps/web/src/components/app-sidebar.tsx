'use client';

import type { Me } from '@cnqt/shared';
import {
  LayoutDashboardIcon,
  LeafIcon,
  ListChecksIcon,
  LogOutIcon,
  ScanSearchIcon,
  SettingsIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { LocaleSwitcher } from './locale-switcher';

type NavKey = 'dashboard' | 'analyze' | 'listings' | 'members' | 'tenant';

interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

const PRIMARY_ITEMS: NavItem[] = [
  { key: 'dashboard', href: '/dashboard', icon: LayoutDashboardIcon },
  { key: 'analyze', href: '/analyze', icon: ScanSearchIcon },
  { key: 'listings', href: '/listings', icon: ListChecksIcon },
];

const SETTINGS_ITEMS: NavItem[] = [
  { key: 'members', href: '/settings/members', icon: UsersIcon, adminOnly: true },
  { key: 'tenant', href: '/settings/tenant', icon: SettingsIcon, adminOnly: true },
];

export function AppSidebar({ me }: { me: Me }) {
  const t = useTranslations('nav');
  const tc = useTranslations('common');
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = me.user.role === 'owner' || me.user.role === 'admin';
  const settings = SETTINGS_ITEMS.filter((i) => !i.adminOnly || isAdmin);

  async function signOut() {
    await getSupabaseBrowser().auth.signOut();
    router.replace('/login');
  }

  const renderItem = (item: NavItem) => {
    const active = pathname === item.href || pathname.startsWith(item.href + '/');
    const Icon = item.icon;
    return (
      <li key={item.key}>
        <Link
          href={item.href}
          className={cn(
            'flex items-center gap-3 rounded-full px-3.5 py-2 text-sm transition-colors',
            active
              ? 'bg-primary font-medium text-primary-foreground'
              : 'text-foreground/75 hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/[0.06]',
          )}
        >
          <Icon className="size-4 shrink-0" />
          <span className="truncate">{t(item.key)}</span>
        </Link>
      </li>
    );
  };

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-sidebar">
      <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <LeafIcon className="size-4" />
        </span>
        <span className="text-sm font-semibold tracking-tight">{tc('appName')}</span>
      </div>

      <div className="mx-3 mb-4 rounded-xl border border-border/80 bg-background px-3.5 py-2.5">
        <div className="truncate text-xs font-medium text-foreground">{me.tenant?.name}</div>
        <div className="truncate text-[11px] text-muted-foreground">{me.user.email}</div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3">
        <ul className="space-y-1">{PRIMARY_ITEMS.map(renderItem)}</ul>

        {settings.length > 0 && (
          <div>
            <div className="px-3.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {t('settings')}
            </div>
            <ul className="space-y-1">{settings.map(renderItem)}</ul>
          </div>
        )}
      </nav>

      <div className="border-t border-border p-4">
        <div className="flex items-center justify-between">
          <LocaleSwitcher />
          <button
            type="button"
            onClick={signOut}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <LogOutIcon className="size-3.5" /> {tc('signOut')}
          </button>
        </div>
      </div>
    </aside>
  );
}
