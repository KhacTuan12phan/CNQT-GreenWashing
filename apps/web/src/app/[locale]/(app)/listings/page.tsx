'use client';

import { CLAIM_TYPES, type ClaimType } from '@cnqt/shared';
import { PlusIcon, SearchIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { EmptyBlock, ErrorBlock, LoadingBlock, PageHeader } from '@/components/common';
import { ClaimTypeBadge } from '@/components/listing/claim-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/form-controls';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import { useListings } from '@/lib/queries';
import { formatDateTime, formatNumber } from '@/lib/utils';

const PAGE = 25;

export default function ListingsPage() {
  const t = useTranslations('listings');
  const tt = useTranslations('claimTypes');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [claimType, setClaimType] = useState<ClaimType | ''>('');
  const [offset, setOffset] = useState(0);

  // Chờ người dùng gõ xong rồi mới truy vấn
  useEffect(() => {
    const h = setTimeout(() => {
      setQ(search.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(h);
  }, [search]);

  const list = useListings({ q: q || undefined, claimType: claimType || undefined, limit: PAGE, offset });
  const data = list.data;

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button asChild size="sm">
            <Link href="/analyze">
              <PlusIcon /> {t('analyzeNew')}
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input className="pl-8" placeholder={t('search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select
          className="w-56"
          value={claimType}
          onChange={(e) => {
            setClaimType(e.target.value as ClaimType | '');
            setOffset(0);
          }}
        >
          <option value="">{t('allTypes')}</option>
          {CLAIM_TYPES.map((ct) => (
            <option key={ct} value={ct}>
              {ct.slice(0, 2)} · {tt(ct)}
            </option>
          ))}
        </Select>
      </div>

      {list.isLoading ? (
        <LoadingBlock />
      ) : list.error ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !data || data.items.length === 0 ? (
        <EmptyBlock>{t('empty')}</EmptyBlock>
      ) : (
        <>
          <div className="rounded-lg border">
            <Table>
              <THead>
                <TR>
                  <TH>{t('columns.title')}</TH>
                  <TH>{t('columns.brand')}</TH>
                  <TH>{t('columns.claims')}</TH>
                  <TH className="text-right">{t('columns.analyzedAt')}</TH>
                </TR>
              </THead>
              <TBody>
                {data.items.map((l) => (
                  <TR key={l.id}>
                    <TD className="max-w-md">
                      <Link href={`/listings/${l.id}`} className="font-medium hover:underline">
                        {l.title}
                      </Link>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        {l.externalId && <span className="font-mono">{l.externalId}</span>}
                        {l.isSynthetic && <Badge variant="muted">{t('synthetic')}</Badge>}
                      </div>
                    </TD>
                    <TD className="text-sm">{l.brand ?? '—'}</TD>
                    <TD>
                      <div className="flex flex-wrap items-center gap-1">
                        {l.claimTypes.map((ct) => (
                          <ClaimTypeBadge key={ct} type={ct} compact />
                        ))}
                        <span className="ml-1 text-xs text-muted-foreground tabular-nums">
                          {l.claimCount > 0 ? `(${formatNumber(l.claimCount, locale)})` : '—'}
                        </span>
                      </div>
                    </TD>
                    <TD className="text-right text-sm whitespace-nowrap text-muted-foreground">
                      {formatDateTime(l.analyzedAt, locale) ?? t('notAnalyzed')}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span className="tabular-nums">
              {t('pageInfo', {
                from: formatNumber(data.offset + 1, locale),
                to: formatNumber(data.offset + data.items.length, locale),
                total: formatNumber(data.total, locale),
              })}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
                {t('prev')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={data.offset + data.items.length >= data.total}
                onClick={() => setOffset(offset + PAGE)}
              >
                {t('next')}
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
