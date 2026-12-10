'use client';

import { SearchIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { ErrorBlock, LoadingBlock } from '@/components/common';
import { ByProduct } from '@/components/overview/by-product';
import { ClaimsTable } from '@/components/overview/claims-table';
import { Conclusion } from '@/components/overview/conclusion';
import { MetricsRow } from '@/components/overview/metrics-row';
import { NotableClaimCard } from '@/components/overview/notable-claim-card';
import { Link } from '@/i18n/navigation';
import { brandName, buildInsights, matchesQuery } from '@/lib/claim-insights';
import { useListingDetails, useListings, useMe, useOverview } from '@/lib/queries';

/** Số sản phẩm (nhiều tuyên bố nhất) được tải chi tiết để dựng bảng và phân bố. */
const DETAIL_LIMIT = 20;

const reportDate = (d: Date) =>
  [d.getDate(), d.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('.') + '.' + d.getFullYear();

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const me = useMe();
  const overview = useOverview();
  const list = useListings({ limit: 200 });
  const [query, setQuery] = useState('');
  const tenant = me.data?.tenant;

  const summaries = useMemo(() => list.data?.items ?? [], [list.data]);
  const detailIds = useMemo(
    () =>
      summaries
        .filter((l) => l.claimCount > 0)
        .sort((a, b) => b.claimCount - a.claimCount)
        .slice(0, DETAIL_LIMIT)
        .map((l) => l.id),
    [summaries],
  );
  const details = useListingDetails(detailIds);
  const insights = useMemo(() => buildInsights(details.data), [details.data]);

  const filteredInsights = useMemo(
    () =>
      insights.filter((i) =>
        matchesQuery(
          query,
          i.claim.text,
          i.snippet.before + i.snippet.mark + i.snippet.after,
          i.listing.title,
          i.listing.externalId,
          i.listing.brand,
        ),
      ),
    [insights, query],
  );
  const filteredSummaries = useMemo(
    () =>
      summaries.filter(
        (l) =>
          matchesQuery(query, l.title, l.externalId, l.brand, l.category) ||
          filteredInsights.some((i) => i.listing.id === l.id),
      ),
    [summaries, filteredInsights, query],
  );

  const notable = insights.find((i) => i.assessment !== 'substantiated') ?? null;
  const claims = overview.data?.claims ?? 0;
  const verified = overview.data?.verifications ?? 0;
  const detailsLoading = list.isLoading || details.isLoading;
  const listedWithClaims = summaries.filter((l) => l.claimCount > 0).length;
  const allListed = list.data ? list.data.items.length === list.data.total : false;

  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <nav aria-label={t('breadcrumb')}>
          <ol className="flex items-center gap-2 text-[13px] text-muted-1">
            {tenant && (
              <>
                <li>{brandName(tenant.name)}</li>
                <li aria-hidden className="text-dash">
                  /
                </li>
              </>
            )}
            <li aria-current="page" className="font-medium text-ink">
              {t('title')}
            </li>
          </ol>
        </nav>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <div className="relative w-full sm:w-60">
            <label htmlFor="overview-search" className="sr-only">
              {t('searchLabel')}
            </label>
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-1"
              aria-hidden
            />
            <input
              id="overview-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchLabel')}
              className="h-10 w-full rounded-[4px] border border-line-2 bg-white pr-3 pl-9 text-[13px] text-ink outline-none placeholder:text-muted-2 focus-visible:border-ink"
            />
          </div>
          {tenant?.settings.isDemo && (
            <span className="inline-flex h-6 items-center rounded-[2px] border border-dashed border-dash px-2 text-xs text-muted-1">
              {t('demoTag')}
            </span>
          )}
          <Link
            href="/analyze"
            className="inline-flex h-10 items-center rounded-[4px] bg-ink px-4 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {t('newAnalysis')}
          </Link>
        </div>
      </header>

      {overview.isLoading ? (
        <LoadingBlock />
      ) : overview.error || !overview.data ? (
        <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} />
      ) : (
        <>
          <section className="grid grid-cols-1 items-end gap-10 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <p className="flex items-center gap-3 text-[13px] text-muted-1">
                <span className="h-px w-6 shrink-0 bg-ink" aria-hidden />
                {t('eyebrow', { date: reportDate(new Date()) })}
              </p>
              <h1 className="mt-6 font-serif text-[44px] leading-[1.04] font-normal tracking-[-0.025em] text-ink sm:text-[56px] lg:text-[64px]">
                {t('headline', { count: claims })}{' '}
                <em className="text-muted-2">
                  {claims === 0
                    ? t('headlineEmpty')
                    : verified > 0
                      ? t('headlineVerified', { count: verified })
                      : t('headlineNoneVerified')}
                </em>
              </h1>
              <p className="mt-6 max-w-[520px] text-base leading-[1.65] text-body-2">
                {claims === 0 ? t('ledeEmpty') : t('lede')}
              </p>
              <Link
                href={claims === 0 ? '/analyze' : notable ? `/listings/${notable.listing.id}` : '/listings'}
                className="mt-7 inline-block text-[15px] font-medium text-ink underline decoration-1 underline-offset-4 hover:decoration-2"
              >
                {claims === 0 ? t('startAnalyze') : t('startReview')}
              </Link>
            </div>
            <div className="max-w-[560px] xl:col-span-5 xl:max-w-none">
              <NotableClaimCard insight={notable} loading={detailsLoading} />
            </div>
          </section>

          <MetricsRow
            overview={overview.data}
            listingsWithClaims={allListed ? listedWithClaims : undefined}
          />

          {list.error || details.error ? (
            <ErrorBlock
              error={list.error ?? details.error}
              onRetry={() => (list.error ? list.refetch() : details.refetch())}
            />
          ) : detailsLoading ? (
            <LoadingBlock />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-10 xl:grid-cols-12">
                <ClaimsTable
                  insights={filteredInsights}
                  query={query}
                  sampleSize={listedWithClaims > DETAIL_LIMIT || !allListed ? detailIds.length : undefined}
                />
                <Conclusion insights={insights} listings={details.data} />
              </div>
              <ByProduct listings={filteredSummaries} insights={insights} query={query} />
            </>
          )}
        </>
      )}
    </div>
  );
}
