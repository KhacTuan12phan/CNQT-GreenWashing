'use client';

import type { Claim, ListingDetail, Verdict, Verification, VerifyBranch } from '@cnqt/shared';
import { AlertTriangleIcon, ExternalLinkIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { EmptyBlock } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatDateTime } from '@/lib/utils';
import { ClaimTypeBadge } from './claim-badge';

const BRANCHES: VerifyBranch[] = ['attribute', 'certification', 'legal'];

const VERDICT_STYLE: Record<Verdict, string> = {
  substantiated: 'border-transparent bg-moss/10 text-moss',
  potentially_misleading: 'border-transparent bg-destructive/10 text-destructive',
  insufficient_info: 'border-transparent bg-secondary text-muted-foreground',
};

export function VerdictBadge({ verdict, className }: { verdict: Verdict | null; className?: string }) {
  const t = useTranslations('listing.verification');
  if (!verdict) return <span className="text-xs text-muted-foreground">-</span>;
  return (
    <Badge className={cn(VERDICT_STYLE[verdict], 'whitespace-nowrap', className)}>
      {t(`verdicts.${verdict}`)}
    </Badge>
  );
}

export function NeedsReviewFlag() {
  const t = useTranslations('listing.verification');
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
      <AlertTriangleIcon className="size-3.5" aria-hidden />
      {t('needsReview')}
    </span>
  );
}

function VerificationRow({ v }: { v: Verification }) {
  const t = useTranslations('listing.verification');
  return (
    <div className="grid gap-1.5 py-3 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-4">
      <div className="text-xs font-medium text-muted-foreground sm:pt-0.5">{t(`branches.${v.branch}`)}</div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <VerdictBadge verdict={v.verdict} />
          <span className="text-sm">{t(`reasons.${v.reason}`)}</span>
          <span className="text-xs text-muted-foreground">
            · {t(`judges.${v.judge}`)}
            {v.confidence !== null && ` · ${t('confidence', { value: v.confidence.toFixed(2) })}`}
          </span>
        </div>
        {v.deltaF !== null && (
          <div className="text-xs text-muted-foreground tabular-nums">
            {t('deltaF', { delta: v.deltaF, tau: v.tau ?? 0 })}
          </div>
        )}
        {v.rationale && <p className="text-sm leading-relaxed text-foreground/85">{v.rationale}</p>}
        {v.rule && (
          <div className="rounded-md border border-border bg-muted/60 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-muted-foreground">{t('cited')}</span>
              <span className="font-medium">{v.rule.code}</span>
              <span className="text-muted-foreground">· {v.rule.jurisdiction}</span>
              {v.rule.sourceUrl && (
                <a
                  href={v.rule.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  {t('source')} <ExternalLinkIcon className="size-3" aria-hidden />
                </a>
              )}
            </div>
            <div className="mt-1">{v.rule.title}</div>
            <div className="mt-0.5 text-muted-foreground">
              {v.rule.articleRef} · {t('paraphrase')}
            </div>
          </div>
        )}
        {v.branch === 'legal' && v.retrieved.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              {t('retrieved', { count: v.retrieved.length })}
            </summary>
            <ul className="mt-1.5 space-y-1">
              {v.retrieved.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span
                    className={cn(
                      'font-medium',
                      r.id === v.rule?.id && 'text-foreground underline underline-offset-2',
                    )}
                  >
                    {r.code}
                  </span>
                  <span className="text-muted-foreground">{r.title}</span>
                  <span className="text-muted-foreground tabular-nums">
                    · {r.via.map((x) => t(`via.${x}`)).join(' + ') || '-'}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}

function ClaimBlock({ claim, rows }: { claim: Claim; rows: Verification[] }) {
  const t = useTranslations('listing.verification');
  const ordered = BRANCHES.flatMap((b) => rows.filter((r) => r.branch === b));
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <ClaimTypeBadge type={claim.type} />
        <span className="font-medium">“{claim.text}”</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>{t('final')}</span>
        <VerdictBadge verdict={claim.finalVerdict} />
        {claim.needsReview && <NeedsReviewFlag />}
      </div>
      <div className="mt-1 divide-y divide-border">
        {ordered.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{t('noRows')}</p>
        ) : (
          ordered.map((v) => <VerificationRow key={v.id} v={v} />)
        )}
      </div>
    </li>
  );
}

export function VerificationCard({ d }: { d: ListingDetail }) {
  const t = useTranslations('listing.verification');
  const tm = useTranslations('listing.meta');
  const locale = useLocale();
  const m = d.verification;
  const listingLevel = d.verifications.filter((v) => v.claimId === null);
  const fallback = m.fallbackReason
    ? (['no_api_key', 'llm_error', 'llm_refused', 'llm_invalid_output'] as const).find(
        (k) => k === m.fallbackReason,
      )
    : undefined;

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <CardTitle>{t('title')}</CardTitle>
        {d.verifiedAt ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{t('verifiedAt', { time: formatDateTime(d.verifiedAt, locale) ?? '' })}</span>
            {m.judge && <span>{t('judgeUsed', { judge: t(`judges.${m.judge}`) })}</span>}
            {m.model && m.judge === 'llm' && <span>{m.model}</span>}
            {m.retrieval && <span>{t('retrievalUsed', { mode: t(`retrieval.${m.retrieval}`) })}</span>}
            {m.tau !== undefined && m.topK !== undefined && (
              <span>{t('params', { tau: m.tau, topK: m.topK })}</span>
            )}
            {m.judge === 'heuristic' && m.fallbackReason && (
              <span>
                {fallback ? tm(`fallbacks.${fallback}`) : t('fallbackOther', { reason: m.fallbackReason })}
              </span>
            )}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">{t('disclaimer')}</p>
        {!d.verifiedAt ? (
          <EmptyBlock>{t('notYet')}</EmptyBlock>
        ) : d.claims.length === 0 && listingLevel.length === 0 ? (
          <EmptyBlock>{t('nothing')}</EmptyBlock>
        ) : (
          <ul className="divide-y divide-border">
            {d.claims.map((c) => (
              <ClaimBlock key={c.id} claim={c} rows={d.verifications.filter((v) => v.claimId === c.id)} />
            ))}
            {listingLevel.length > 0 && (
              <li className="py-4 last:pb-0">
                <div className="text-sm font-medium">{t('listingLevel')}</div>
                <div className="mt-1 divide-y divide-border">
                  {listingLevel.map((v) => (
                    <VerificationRow key={v.id} v={v} />
                  ))}
                </div>
              </li>
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
