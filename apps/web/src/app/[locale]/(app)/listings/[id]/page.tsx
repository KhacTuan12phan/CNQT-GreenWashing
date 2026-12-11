'use client';

import type { Claim, ListingDetail } from '@cnqt/shared';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ClockIcon,
  ImagePlusIcon,
  Loader2Icon,
  RefreshCwIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { EmptyBlock, ErrorBlock, LoadingBlock, PageHeader } from '@/components/common';
import { ClaimLegend, ClaimTypeBadge } from '@/components/listing/claim-badge';
import { FiberChart } from '@/components/listing/fiber-chart';
import { HighlightedText } from '@/components/listing/highlighted-text';
import { NeedsReviewFlag, VerdictBadge, VerificationCard } from '@/components/listing/verification-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/form-controls';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import { useAssetUpload, useListing, useListingMutations, useMe } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';
import { formatDateTime } from '@/lib/utils';

const WRITER = ['owner', 'admin', 'reviewer', 'analyst'];

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('listing');
  const locale = useLocale();
  const me = useMe();
  const listing = useListing(id);
  const { reanalyze, verify } = useListingMutations();
  const tv = useTranslations('listing.verification');
  const toastError = useToastError();
  const canWrite = WRITER.includes(me.data?.user.role ?? '');

  if (listing.isLoading) return <LoadingBlock />;
  if (listing.error || !listing.data) return <ErrorBlock error={listing.error} onRetry={() => listing.refetch()} />;
  const d = listing.data;

  return (
    <>
      <Link href="/listings" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> {t('back')}
      </Link>
      <PageHeader
        title={d.title}
        description={[d.brand, d.category, d.externalId].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            {d.isSynthetic && <Badge variant="muted">{t('synthetic')}</Badge>}
            {canWrite && (
              <Button
                variant="outline"
                size="sm"
                disabled={reanalyze.isPending}
                onClick={() =>
                  reanalyze.mutate(d.id, { onSuccess: () => toast.success(t('reanalyzed')), onError: toastError })
                }
              >
                {reanalyze.isPending ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
                {reanalyze.isPending ? t('reanalyzing') : t('reanalyze')}
              </Button>
            )}
            {canWrite && (
              <Button
                variant="outline"
                size="sm"
                disabled={verify.isPending || reanalyze.isPending}
                onClick={() => verify.mutate(d.id, { onSuccess: () => toast.success(tv('verified')), onError: toastError })}
              >
                {verify.isPending ? <Loader2Icon className="animate-spin" /> : <ShieldCheckIcon />}
                {verify.isPending ? tv('verifying') : tv('verify')}
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {d.analyzedAt && (
          <span className="inline-flex items-center gap-2">
            <ClockIcon className="size-3.5" />
            {t('analyzedAt', { time: formatDateTime(d.analyzedAt, locale) ?? '' })}
          </span>
        )}
        <span>
          {t('languages.original', { lang: t(`languages.names.${d.language}`) })}
          {d.languages.length > 1 && ` · ${t('languages.available', { list: d.languages.map((l) => l.toUpperCase()).join(', ') })}`}
        </span>
      </div>
      {d.fallback && (
        <p role="note" className="mb-6 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-sm text-foreground/85">
          {t('languages.fallback', { lang: t(`languages.names.${d.displayLanguage}`) })}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-6">
          <HighlightCard d={d} />
          <ClaimsCard claims={d.claims} />
          <VerificationCard d={d} />
        </div>
        <div className="min-w-0 space-y-6">
          <FibersCard d={d} />
          <CertificationsCard d={d} />
          <AssetsCard d={d} canWrite={canWrite} />
        </div>
      </div>
    </>
  );
}

function HighlightCard({ d }: { d: ListingDetail }) {
  const t = useTranslations('listing');
  const ts = useTranslations('sources');
  const of = (source: Claim['source'], idx: number | null = null) =>
    d.claims.filter((c) => c.source === source && (idx === null || c.sourceIndex === idx));

  const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="grid gap-1 sm:grid-cols-[110px_minmax(0,1fr)] sm:gap-3">
      <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase sm:pt-0.5">{label}</div>
      <div className="text-sm leading-relaxed">{children}</div>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('highlighted')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <ClaimLegend />
        <div className="space-y-3 border-t border-border pt-4">
          <Row label={ts('title')}>
            <span className="font-medium">
              <HighlightedText text={d.title} claims={of('title')} />
            </span>
          </Row>
          {d.description && (
            <Row label={ts('description')}>
              <HighlightedText text={d.description} claims={of('description')} />
            </Row>
          )}
          {d.bullets.length > 0 && (
            <Row label={ts('bullet')}>
              <ul className="list-disc space-y-1 pl-4">
                {d.bullets.map((b, i) => (
                  <li key={i}>
                    <HighlightedText text={b} claims={of('bullet', i)} />
                  </li>
                ))}
              </ul>
            </Row>
          )}
          {d.badges.length > 0 && (
            <Row label={ts('badge')}>
              <div className="flex flex-wrap gap-2">
                {d.badges.map((b, i) => (
                  <span key={i} className="rounded-full border border-border px-2.5 py-0.5">
                    <HighlightedText text={b} claims={of('badge', i)} />
                  </span>
                ))}
              </div>
            </Row>
          )}
          {d.composition && (
            <Row label={ts('composition')}>
              <span className="font-mono text-xs">{d.composition}</span>
            </Row>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ClaimsCard({ claims }: { claims: Claim[] }) {
  const t = useTranslations('listing');
  const ts = useTranslations('sources');
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('claims', { count: claims.length })}</CardTitle>
      </CardHeader>
      <CardContent>
        {claims.length === 0 ? (
          <EmptyBlock>{t('noClaims')}</EmptyBlock>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <TR>
                  <TH>{t('claimCols.type')}</TH>
                  <TH>{t('claimCols.text')}</TH>
                  <TH>{t('claimCols.target')}</TH>
                  <TH className="text-right">{t('claimCols.share')}</TH>
                  <TH>{t('claimCols.specificity')}</TH>
                  <TH className="text-right">{t('claimCols.confidence')}</TH>
                  <TH>{t('claimCols.verdict')}</TH>
                </TR>
              </THead>
              <TBody>
                {claims.map((c) => (
                  <TR key={c.id} className="align-top">
                    <TD>
                      <ClaimTypeBadge type={c.type} />
                    </TD>
                    <TD className="max-w-xs">
                      <div className="font-medium">“{c.text}”</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {ts(c.source)}
                        {c.sourceIndex !== null ? ` #${c.sourceIndex + 1}` : ''}
                      </div>
                      {c.rationale && <div className="mt-1 text-xs text-muted-foreground">{c.rationale}</div>}
                    </TD>
                    <TD className="text-sm whitespace-nowrap">
                      {[c.targetFiber, c.targetQualifier ? t(`flags.${c.targetQualifier}`) : null].filter(Boolean).join(' · ') || '-'}
                    </TD>
                    <TD className="text-right text-sm whitespace-nowrap tabular-nums">
                      {c.claimedSharePct === null ? (
                        '-'
                      ) : (
                        <>
                          {c.claimedSharePct}%
                          {c.shareImplied && <div className="text-xs text-muted-foreground">{t('implied')}</div>}
                        </>
                      )}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2" title={pct(c.specificity)}>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                          <div className="h-full rounded-full bg-foreground" style={{ width: pct(c.specificity) }} />
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">{c.specificity.toFixed(2)}</span>
                      </div>
                    </TD>
                    <TD className="text-right text-xs text-muted-foreground tabular-nums">{c.confidence.toFixed(2)}</TD>
                    <TD>
                      <div className="flex flex-col items-start gap-1">
                        <VerdictBadge verdict={c.finalVerdict} />
                        {c.needsReview && <NeedsReviewFlag />}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FibersCard({ d }: { d: ListingDetail }) {
  const t = useTranslations('listing');
  const f = d.fibers;
  const warn = (w: ListingDetail['fibers']['warnings'][number]) => {
    switch (w.code) {
      case 'sum_not_100':
        return t('warnings.sum_not_100', { part: t(`parts.${w.part ?? 'all'}`), total: w.total ?? 0 });
      case 'missing_share':
      case 'unknown_fiber':
      case 'bamboo_unqualified':
      case 'share_out_of_range':
        return t(`warnings.${w.code}`, { token: w.token ?? '' });
      default:
        return t('warnings.empty');
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('fibers')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {f.components.length === 0 ? (
          <EmptyBlock>{t('fibersEmpty')}</EmptyBlock>
        ) : (
          <>
            <FiberChart fibers={f} />
            <Table>
              <THead>
                <TR>
                  <TH>{t('fiberCols.part')}</TH>
                  <TH>{t('fiberCols.fiber')}</TH>
                  <TH className="text-right">{t('fiberCols.share')}</TH>
                  <TH>{t('fiberCols.flags')}</TH>
                </TR>
              </THead>
              <TBody>
                {f.components.map((c) => (
                  <TR key={c.ord}>
                    <TD className="text-xs text-muted-foreground">{t(`parts.${c.part ?? 'all'}`)}</TD>
                    <TD>
                      <div className="font-medium">{c.fiber}</div>
                      <div className="text-xs text-muted-foreground">
                        {t(`families.${c.family}`)} · <span className="font-mono">{c.rawToken}</span>
                      </div>
                    </TD>
                    <TD className="text-right tabular-nums">{c.sharePct === null ? '-' : `${c.sharePct}%`}</TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {c.isRecycled && <Badge variant="secondary">{t('flags.recycled')}</Badge>}
                        {c.isOrganic && <Badge variant="secondary">{t('flags.organic')}</Badge>}
                        {c.bambooMarketing && <Badge variant="warning">{t('flags.bamboo')}</Badge>}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </>
        )}
        {f.warnings.length > 0 && (
          <ul className="space-y-1.5">
            {f.warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg bg-warning/10 p-2.5 text-xs text-foreground">
                <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
                <span>{warn(w)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function CertificationsCard({ d }: { d: ListingDetail }) {
  const t = useTranslations('listing');
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('certifications')}</CardTitle>
      </CardHeader>
      <CardContent>
        {d.certifications.length === 0 ? (
          <EmptyBlock>{t('certsEmpty')}</EmptyBlock>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {d.certifications.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <div className="font-medium">{c.rawLabel}</div>
                  {c.licenseNo && <div className="font-mono text-xs text-muted-foreground">{c.licenseNo}</div>}
                </div>
                <Badge variant={c.claimId ? 'outline' : 'secondary'}>{c.claimId ? t('certDetected') : t('certDeclared')}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function AssetsCard({ d, canWrite }: { d: ListingDetail; canWrite: boolean }) {
  const t = useTranslations('listing');
  const upload = useAssetUpload(d.id);
  const toastError = useToastError();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<'product' | 'certificate'>('product');

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('assets')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {d.assets.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('assetsEmpty')}</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {d.assets.map((a) => (
              <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="group block" title={t(`assetKinds.${a.kind}`)}>
                <img src={a.url} alt={t(`assetKinds.${a.kind}`)} className="aspect-square w-full rounded-lg border border-border object-cover" />
                <span className="mt-1 block text-[11px] text-muted-foreground">{t(`assetKinds.${a.kind}`)}</span>
              </a>
            ))}
          </div>
        )}
        {canWrite && (
          <div className="flex items-center gap-2">
            <Select className="w-40" value={kind} onChange={(e) => setKind(e.target.value as 'product' | 'certificate')}>
              <option value="product">{t('assetKinds.product')}</option>
              <option value="certificate">{t('assetKinds.certificate')}</option>
            </Select>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file)
                  upload.mutate({ file, kind }, { onSuccess: () => toast.success(t('uploaded')), onError: toastError });
              }}
            />
            <Button variant="outline" size="sm" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
              {upload.isPending ? <Loader2Icon className="animate-spin" /> : <ImagePlusIcon />}
              {upload.isPending ? t('uploading') : t('upload')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
