'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { cn } from '@/lib/utils';

export function LocaleSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations('common');
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  return (
    <div className={cn('inline-flex items-center rounded-full border border-border bg-background p-0.5 text-xs', className)} aria-label={t('language')}>
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          onClick={() => start(() => router.replace(pathname, { locale: l }))}
          className={cn(
            'cursor-pointer rounded-full px-2.5 py-0.5 font-medium uppercase transition-colors',
            l === locale ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
