'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { claimTypeCode, specificityLevel, type ClaimInsight } from '@/lib/claim-insights';
import { AssessmentLabel, ClaimQuote, SectionTitle } from './primitives';

const MAX_ROWS = 8;

/** Bảng tuyên bố, cụm từ được phát hiện tô dạ quang, xếp theo mức cần xem trước. */
export function ClaimsTable({
  insights,
  query,
  sampleSize,
}: {
  insights: ClaimInsight[];
  query: string;
  /** Có giá trị khi bảng chỉ tính trên một phần sản phẩm. */
  sampleSize?: number;
}) {
  const t = useTranslations('dashboard.claimsTable');
  const tt = useTranslations('claimTypes');
  const rows = insights.slice(0, MAX_ROWS);

  return (
    <section aria-labelledby="claims-table-title" className="min-w-0 xl:col-span-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <SectionTitle id="claims-table-title">{t('title')}</SectionTitle>
        <div className="flex items-baseline gap-4 text-[13px] text-muted-1">
          {insights.length > 0 && <span>{t('summary', { shown: rows.length, total: insights.length })}</span>}
          <Link
            href="/listings"
            className="font-medium whitespace-nowrap text-ink underline decoration-1 underline-offset-4"
          >
            {t('viewAll')}
          </Link>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto rounded-[4px] border border-line bg-white">
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-1">
            {query ? t('noMatch', { q: query }) : t('empty')}
          </p>
        ) : (
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="h-10 px-5 text-xs font-normal text-muted-1">
                  {t('cols.claim')}
                </th>
                <th scope="col" className="h-10 px-4 text-xs font-normal text-muted-1">
                  {t('cols.product')}
                </th>
                <th scope="col" className="h-10 px-4 text-xs font-normal text-muted-1">
                  {t('cols.specificity')}
                </th>
                <th scope="col" className="h-10 px-5 text-xs font-normal text-muted-1">
                  {t('cols.assessment')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ claim, listing, snippet, assessment, verified }) => {
                const level = specificityLevel(claim.specificity);
                return (
                  <tr key={claim.id} className="border-b border-line align-top last:border-0">
                    <td className="w-[48%] px-5 py-4">
                      <p className="font-serif text-[17px] leading-[1.45] text-ink">
                        <ClaimQuote snippet={snippet} />
                      </p>
                      <p className="mt-1.5 text-xs text-muted-2">
                        {claimTypeCode(claim.type)} · {tt(claim.type)}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        href={`/listings/${listing.id}`}
                        className="line-clamp-2 text-[13px] leading-[1.45] font-medium text-ink hover:underline hover:underline-offset-4"
                      >
                        {listing.title}
                      </Link>
                      {listing.externalId && (
                        <div className="mt-1 text-xs whitespace-nowrap text-muted-2">
                          {listing.externalId}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2 pt-1.5 whitespace-nowrap">
                        <span className="relative h-1 w-10 bg-line" aria-hidden>
                          <span
                            className="absolute inset-y-0 left-0 bg-ink"
                            style={{ width: `${Math.round(claim.specificity * 100)}%` }}
                          />
                        </span>
                        <span className="text-xs text-muted-1">{t(`specificity.${level}`)}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="pt-1">
                        <AssessmentLabel assessment={assessment} />
                        {verified && <div className="mt-1 text-[11px] text-muted-2">{t('verifiedTag')}</div>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <p className="mt-3 max-w-[640px] text-xs leading-[1.6] text-muted-2">
        {t('footnote')}
        {sampleSize !== undefined && <> {t('sample', { count: sampleSize })}</>}
      </p>
    </section>
  );
}
