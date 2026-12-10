'use client';

import type { Overview } from '@cnqt/shared';
import { useLocale, useTranslations } from 'next-intl';
import { cn, formatNumber } from '@/lib/utils';

type MetricKey = 'listings' | 'claims' | 'verifications' | 'reviews';
const KEYS: MetricKey[] = ['listings', 'claims', 'verifications', 'reviews'];

/** Hàng chỉ số kẻ ngang: 4 số liệu cũ, ngăn bằng đường kẻ dọc mảnh. */
export function MetricsRow({
  overview,
  listingsWithClaims,
}: {
  overview: Overview;
  listingsWithClaims?: number;
}) {
  const t = useTranslations('dashboard');
  const locale = useLocale();
  const pct = (n: number) =>
    formatNumber(overview.claims > 0 ? Math.round((n / overview.claims) * 100) : 0, locale);
  const avg =
    overview.listings > 0
      ? new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 }).format(
          overview.claims / overview.listings,
        )
      : '0';

  const notes: Record<MetricKey, string | null> = {
    listings:
      listingsWithClaims === undefined ? null : t('metrics.listingsNote', { count: listingsWithClaims }),
    claims: t('metrics.claimsNote', { avg }),
    verifications: t('metrics.verificationsNote', { pct: pct(overview.verifications) }),
    reviews: t('metrics.reviewsNote', { pct: pct(overview.reviews) }),
  };

  return (
    <section aria-label={t('metrics.label')} className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
      {KEYS.map((k, i) => {
        const v = overview[k];
        return (
          <div
            key={k}
            className={cn(
              'border-line-2 py-6 pr-6',
              i % 2 === 1 ? 'border-l pl-6' : 'pl-0',
              i >= 2 && 'border-t border-t-line lg:border-t-0',
              i === 2 && 'lg:border-l lg:pl-6',
            )}
          >
            <div className="text-[13px] text-muted-1">{t(`stats.${k}`)}</div>
            <div
              className={cn(
                'mt-3 font-serif text-[44px] leading-none font-normal tracking-[-0.02em] tabular-nums',
                v === 0 ? 'text-muted-2' : 'text-ink',
              )}
            >
              {formatNumber(v, locale)}
            </div>
            {notes[k] && <div className="mt-2.5 text-xs text-muted-2">{notes[k]}</div>}
          </div>
        );
      })}
    </section>
  );
}
