'use client';

import type { ListingDetail } from '@cnqt/shared';
import { useLocale, useTranslations } from 'next-intl';
import { ASSESSMENTS, distribution, type ClaimInsight } from '@/lib/claim-insights';
import { formatNumber } from '@/lib/utils';
import { AssessmentLabel, DistributionBar, SectionTitle, segmentStyle } from './primitives';

const shorten = (s: string, max = 48) => (s.length > max ? s.slice(0, max).replace(/\s\S*$/, '') + '…' : s);

/** Khối "Kết luận": câu kết luận, thanh phân bố và các bước nên làm tiếp. */
export function Conclusion({ insights, listings }: { insights: ClaimInsight[]; listings: ListingDetail[] }) {
  const t = useTranslations('dashboard.conclusion');
  const locale = useLocale();
  const total = insights.length;
  const weak = insights.filter((i) => i.assessment === 'greenwash' || i.assessment === 'no_evidence').length;
  const segments = distribution(insights);

  const absolute = insights.filter((i) => i.absolute && i.assessment !== 'substantiated');
  const noCert = listings.filter((l) => l.claims.length > 0 && l.certifications.length === 0).length;
  const toVerify = insights.filter((i) => i.assessment === 'greenwash' && !i.verified).length;
  const unverified = insights.filter((i) => !i.verified).length;

  const steps: string[] = [];
  if (absolute[0])
    steps.push(t('steps.absolute', { count: absolute.length, example: shorten(absolute[0].claim.text) }));
  if (noCert > 0) steps.push(t('steps.noCert', { count: noCert }));
  if (toVerify > 0) steps.push(t('steps.verify', { count: toVerify }));
  else if (unverified > 0) steps.push(t('steps.review', { count: unverified }));

  const legend = ASSESSMENTS.map((a) => {
    const items = insights.filter((i) => i.assessment === a);
    return { assessment: a, count: items.length, verified: items.every((i) => i.verified) };
  }).filter((l) => l.count > 0);

  return (
    <section aria-labelledby="conclusion-title" className="min-w-0 xl:col-span-4">
      <SectionTitle id="conclusion-title">{t('title')}</SectionTitle>
      <p className="mt-5 font-serif text-[21px] leading-[1.4] text-ink">
        {weak > 0 ? t('lead', { weak, total }) : t('leadClean')}
      </p>

      {total > 0 && (
        <div className="mt-7">
          <div className="mb-2.5 text-xs text-muted-1">{t('distribution', { total })}</div>
          <DistributionBar segments={segments} label={t('distribution', { total })} />
          <ul className="mt-4 space-y-2">
            {legend.map((l) => (
              <li key={l.assessment} className="flex items-center gap-2.5">
                <span
                  className="size-2.5 shrink-0"
                  style={segmentStyle(l.assessment, l.verified)}
                  aria-hidden
                />
                <AssessmentLabel assessment={l.assessment} className="[&>span:first-child]:hidden" />
                <span className="ml-auto text-[13px] text-body-2 tabular-nums">
                  {formatNumber(l.count, locale)}
                </span>
              </li>
            ))}
          </ul>
          {segments.some((s) => !s.verified) && <p className="mt-3 text-xs text-muted-2">{t('striped')}</p>}
        </div>
      )}

      {steps.length > 0 && (
        <>
          <h3 className="mt-8 text-xs text-muted-1">{t('next')}</h3>
          <ol className="mt-2.5 border-t border-line">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-4 border-b border-line py-4">
                <span className="w-4 shrink-0 font-serif text-[20px] leading-[1.1] text-muted-2 tabular-nums">
                  {i + 1}
                </span>
                <p className="text-sm leading-[1.55] text-body-2">{s}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
