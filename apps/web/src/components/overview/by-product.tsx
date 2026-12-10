'use client';

import type { ListingSummary } from '@cnqt/shared';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ASSESSMENTS, distribution, type ClaimInsight } from '@/lib/claim-insights';
import { AssessmentLabel, DistributionBar, SectionTitle } from './primitives';

const MAX_ROWS = 8;

interface Row {
  listing: ListingSummary;
  insights: ClaimInsight[];
  greenwash: number;
}

/** Khối "Theo sản phẩm": mỗi sản phẩm một thanh phân bố tuyên bố. */
export function ByProduct({
  listings,
  insights,
  query,
}: {
  listings: ListingSummary[];
  insights: ClaimInsight[];
  query: string;
}) {
  const t = useTranslations('dashboard.byProduct');

  const byListing = new Map<string, ClaimInsight[]>();
  for (const i of insights) byListing.set(i.listing.id, [...(byListing.get(i.listing.id) ?? []), i]);

  const rows: Row[] = listings
    // sản phẩm có tuyên bố nhưng chưa tải chi tiết thì bỏ qua (không vẽ được thanh)
    .filter((l) => l.claimCount === 0 || byListing.has(l.id))
    .map((l) => {
      const items = byListing.get(l.id) ?? [];
      return {
        listing: l,
        insights: items,
        greenwash: items.filter((i) => i.assessment === 'greenwash').length,
      };
    })
    .sort((a, b) => b.greenwash - a.greenwash || b.listing.claimCount - a.listing.claimCount)
    .slice(0, MAX_ROWS);

  return (
    <section aria-labelledby="by-product-title" className="grid grid-cols-1 gap-10 xl:grid-cols-12">
      <div className="xl:col-span-4">
        <SectionTitle id="by-product-title">{t('title')}</SectionTitle>
        <p className="mt-4 max-w-[340px] text-sm leading-[1.6] text-body-2">{t('desc')}</p>
        <Link
          href="/listings"
          className="mt-5 inline-block text-sm font-medium text-ink underline decoration-1 underline-offset-4"
        >
          {t('all')}
        </Link>
      </div>

      <div className="min-w-0 xl:col-span-8">
        {rows.length === 0 ? (
          <p className="border-y border-line py-10 text-center text-sm text-muted-1">
            {t('noMatch', { q: query })}
          </p>
        ) : (
          <ul className="border-t border-line">
            {rows.map(({ listing, insights: items }) => {
              const worst = ASSESSMENTS.find((a) => items.some((i) => i.assessment === a));
              const count = t('claims', { count: listing.claimCount });
              return (
                <li
                  key={listing.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-3 border-b border-line py-4 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_120px]"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/listings/${listing.id}`}
                      className="block truncate text-sm font-medium text-ink hover:underline hover:underline-offset-4"
                    >
                      {listing.title}
                    </Link>
                    <div className="mt-1 truncate text-xs text-muted-2">
                      {[listing.externalId, listing.category].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="order-last col-span-2 flex items-center gap-3 sm:order-none sm:col-span-1">
                    <DistributionBar
                      segments={distribution(items)}
                      label={worst ? count : t('none')}
                      className="flex-1"
                    />
                    <span className="w-[76px] shrink-0 text-right text-xs whitespace-nowrap text-muted-1 tabular-nums">
                      {count}
                    </span>
                  </div>
                  <div className="text-right">{worst && <AssessmentLabel assessment={worst} />}</div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
