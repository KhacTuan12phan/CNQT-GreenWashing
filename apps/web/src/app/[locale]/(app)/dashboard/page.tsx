'use client';

import type { Overview } from '@cnqt/shared';
import { ArrowRightIcon, PlusIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { useMe, useOverview } from '@/lib/queries';
import { formatNumber } from '@/lib/utils';

const STAT_KEYS: (keyof Overview)[] = ['listings', 'claims', 'verifications', 'reviews'];

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const to = useTranslations('onboarding');
  const tn = useTranslations('nav');
  const locale = useLocale();
  const me = useMe();
  const overview = useOverview();
  const tenant = me.data?.tenant;

  return (
    <>
      <PageHeader
        title={t('title')}
        description={tenant ? t('tenantInfo', { tenant: tenant.name, type: to(`types.${tenant.type}`) }) : undefined}
        actions={
          <>
            {tenant?.settings.isDemo && <Badge variant="muted">{t('demoBadge')}</Badge>}
            <Button asChild size="sm">
              <Link href="/analyze">
                <PlusIcon /> {tn('analyze')}
              </Link>
            </Button>
          </>
        }
      />

      {overview.isLoading ? (
        <LoadingBlock />
      ) : overview.error ? (
        <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STAT_KEYS.map((k) => {
            const v = overview.data?.[k] ?? 0;
            return (
              <Card key={k}>
                <CardHeader className="pb-2">
                  <CardDescription>{t(`stats.${k}`)}</CardDescription>
                </CardHeader>
                <CardContent>
                  {v === 0 ? (
                    <span className="text-2xl font-semibold text-muted-foreground/60 tabular-nums">0</span>
                  ) : (
                    <span className="text-3xl font-semibold tracking-tight tabular-nums">{formatNumber(v, locale)}</span>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/listings">
            {tn('listings')} <ArrowRightIcon />
          </Link>
        </Button>
      </div>
    </>
  );
}
