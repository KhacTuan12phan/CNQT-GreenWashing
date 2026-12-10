'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { claimTypeCode, specificityLevel, type ClaimInsight } from '@/lib/claim-insights';
import { AssessmentLabel, ClaimQuote, PenArrow } from './primitives';

function CardShell({ children }: { children: ReactNode }) {
  return <article className="rounded-[4px] border border-line bg-white px-7 pt-7 pb-6">{children}</article>;
}

/** Thẻ "Tuyên bố đáng chú ý": tuyên bố có điểm ưu tiên cao nhất, kèm ghi chú bút đỏ. */
export function NotableClaimCard({ insight, loading }: { insight: ClaimInsight | null; loading: boolean }) {
  const t = useTranslations('dashboard.notable');
  const tc = useTranslations('common');
  const tt = useTranslations('claimTypes');

  if (!insight) {
    return (
      <CardShell>
        <p className="text-xs text-muted-1">{t('title')}</p>
        <p className="mt-6 font-serif text-[22px] leading-[1.35] text-muted-2">
          {loading ? tc('loading') : t('empty')}
        </p>
      </CardShell>
    );
  }

  const { claim, listing, snippet } = insight;
  const level = specificityLevel(claim.specificity);
  const reason = insight.absolute
    ? t('reasons.absolute')
    : level === 'low'
      ? t('reasons.vague')
      : level === 'mid'
        ? t('reasons.unquantified')
        : t('reasons.specific');
  const evidence = listing.certifications.length === 0 ? t('noCert') : t('certUnchecked');

  return (
    <CardShell>
      <div className="flex items-baseline justify-between gap-4 text-xs text-muted-1">
        <span>{t('title')}</span>
        {listing.externalId && <span className="truncate">{listing.externalId}</span>}
      </div>
      <h3 className="mt-4 text-[13px] font-medium text-ink">{listing.title}</h3>

      <blockquote className="mt-3 font-serif text-[27px] leading-[1.35] font-normal text-ink">
        <ClaimQuote snippet={snippet} />
      </blockquote>

      <div className="mt-2 flex items-end gap-1.5 pl-12 text-red-pen">
        <PenArrow className="mb-3 shrink-0" />
        <p className="-rotate-[1.5deg] font-hand text-[21px] leading-[1.2]">
          {reason} - {evidence}
        </p>
      </div>

      <footer className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-line pt-[18px] text-xs text-muted-1">
        <AssessmentLabel assessment={insight.assessment} />
        <span aria-hidden className="text-dash">
          ·
        </span>
        <span>
          {claimTypeCode(claim.type)} · {tt(claim.type)}
        </span>
        <Link
          href={`/listings/${listing.id}`}
          className="ml-auto text-[13px] font-medium text-ink underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          {t('open')}
        </Link>
      </footer>
    </CardShell>
  );
}
