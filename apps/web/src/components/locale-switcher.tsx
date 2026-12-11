'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { cn } from '@/lib/utils';

export function LocaleSwitcher({
  className,
  variant = 'default',
}: {
  className?: string;
  variant?: 'default' | 'sidebar' | 'paper';
}) {
  const locale = useLocale();
  const t = useTranslations('common');
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const sidebar = variant === 'sidebar';
  const paper = variant === 'paper';

  return (
    <div
      role="group"
      className={cn(
        sidebar || paper
          ? 'inline-flex items-center gap-1 text-xs'
          : 'inline-flex items-center rounded-full border border-border bg-background p-0.5 text-xs',
        className,
      )}
      aria-label={t('language')}
    >
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          aria-pressed={l === locale}
          onClick={() => start(() => router.replace(pathname, { locale: l }))}
          className={cn(
            'cursor-pointer font-medium uppercase transition-colors',
            sidebar || paper ? 'rounded-[3px] px-2 py-0.5' : 'rounded-full px-2.5 py-0.5',
            sidebar
              ? l === locale
                ? 'bg-paper text-ink'
                : 'text-side-text hover:text-white'
              : paper
                ? l === locale
                  ? 'bg-ink text-paper'
                  : 'text-muted-1 hover:text-ink'
                : l === locale
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
