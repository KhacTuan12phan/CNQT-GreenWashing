'use client';

import type { Me } from '@cnqt/shared';
import {
  BarChart3Icon,
  BookOpenIcon,
  ClipboardCheckIcon,
  FileSpreadsheetIcon,
  GaugeIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  LeafIcon,
  ListChecksIcon,
  LogOutIcon,
  ScaleIcon,
  ScanSearchIcon,
  SettingsIcon,
  UsersIcon,
  WebhookIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { publicEnv } from '@/lib/env';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { LocaleSwitcher } from './locale-switcher';
import { Badge } from './ui/badge';

type NavKey =
  | 'dashboard'
  | 'analyze'
  | 'listings'
  | 'batch'
  | 'review'
  | 'financial'
  | 'rules'
  | 'metrics'
  | 'apiKeys'
  | 'webhooks'
  | 'members'
  | 'tenant';

interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  /** Giai đoạn sẽ triển khai; có giá trị = chưa dùng được */
  phase?: number;
  adminOnly?: boolean;
}

const SECTIONS: { title: 'overview' | 'workspace' | 'settings'; items: NavItem[] }[] = [
  { title: 'overview', items: [{ key: 'dashboard', href: '/dashboard', icon: LayoutDashboardIcon }] },
  {
    title: 'workspace',
    items: [
      { key: 'analyze', href: '/analyze', icon: ScanSearchIcon },
      { key: 'listings', href: '/listings', icon: ListChecksIcon },
      { key: 'batch', href: '/batch', icon: FileSpreadsheetIcon, phase: 5 },
      { key: 'review', href: '/review', icon: ClipboardCheckIcon, phase: 5 },
      { key: 'financial', href: '/financial', icon: BarChart3Icon, phase: 6 },
      { key: 'rules', href: '/rules', icon: ScaleIcon, phase: 3 },
      { key: 'metrics', href: '/metrics', icon: GaugeIcon, phase: 7 },
    ],
  },
  {
    title: 'settings',
    items: [
      { key: 'apiKeys', href: '/settings/api-keys', icon: KeyRoundIcon, adminOnly: true },
      { key: 'webhooks', href: '/settings/webhooks', icon: WebhookIcon, adminOnly: true },
      { key: 'members', href: '/settings/members', icon: UsersIcon, adminOnly: true },
      { key: 'tenant', href: '/settings/tenant', icon: SettingsIcon, adminOnly: true },
    ],
  },
];

export function AppSidebar({ me }: { me: Me }) {
  const t = useTranslations('nav');
  const tc = useTranslations('common');
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = me.user.role === 'owner' || me.user.role === 'admin';

  async function signOut() {
    await getSupabaseBrowser().auth.signOut();
    router.replace('/login');
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r bg-sidebar">
      <div className="flex items-center gap-2 px-5 py-4">
        <LeafIcon className="size-5 text-primary" />
        <span className="text-sm font-semibold">{tc('appName')}</span>
      </div>
      <div className="px-5 pb-3 text-xs text-muted-foreground">
        <div className="truncate font-medium text-foreground">{me.tenant?.name}</div>
        <div className="truncate">{me.user.email}</div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {SECTIONS.map((section) => {
          const items = section.items.filter((i) => !i.adminOnly || isAdmin);
          if (items.length === 0) return null;
          return (
            <div key={section.title}>
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t(section.title)}
              </div>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + '/');
                  const Icon = item.icon;
                  const content = (
                    <>
                      <Icon className="size-4" />
                      <span className="flex-1 truncate">{t(item.key)}</span>
                      {item.phase && <Badge variant="muted">{t('comingIn', { phase: item.phase })}</Badge>}
                    </>
                  );
                  const cls = cn(
                    'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm',
                    active ? 'bg-primary/10 font-medium text-primary' : 'text-foreground/80',
                    item.phase ? 'cursor-not-allowed opacity-60' : 'hover:bg-accent',
                  );
                  return (
                    <li key={item.key}>
                      {item.phase ? (
                        <span className={cls} aria-disabled>
                          {content}
                        </span>
                      ) : (
                        <Link href={item.href} className={cls}>
                          {content}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="space-y-2 border-t p-3">
        <a
          href={`${publicEnv.apiUrl}/docs`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground/80 hover:bg-accent"
        >
          <BookOpenIcon className="size-4" /> {t('apiDocs')}
        </a>
        <div className="flex items-center justify-between px-2">
          <LocaleSwitcher />
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <LogOutIcon className="size-3.5" /> {tc('signOut')}
          </button>
        </div>
      </div>
    </aside>
  );
}
