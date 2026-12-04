'use client';

import type { Overview } from '@cnqt/shared';
import { InfoIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMe, useOverview } from '@/lib/queries';
import { formatNumber } from '@/lib/utils';

const STAT_KEYS: (keyof Overview)[] = ['listings', 'claims', 'verifications', 'reviews', 'activeApiKeys'];
const ROADMAP = ['g2', 'g3', 'g4', 'g5', 'g6', 'g7'] as const;

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const tc = useTranslations('common');
  const to = useTranslations('onboarding');
  const locale = useLocale();
  const me = useMe();
  const overview = useOverview();
  const tenant = me.data?.tenant;
  const name = me.data?.user.displayName;

  return (
    <>
      <PageHeader
        title={name ? t('welcomeName', { name }) : t('welcome')}
        description={tenant ? t('tenantInfo', { tenant: tenant.name, type: to(`types.${tenant.type}`) }) : undefined}
        actions={tenant?.settings.isDemo ? <Badge variant="warning">{t('demoBadge')}</Badge> : undefined}
      />

      <div className="mb-6 flex items-start gap-2 rounded-lg border bg-secondary/40 p-3 text-sm">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-primary" />
        <span>{tc('responsibleNote')}</span>
      </div>

      {overview.isLoading ? (
        <LoadingBlock />
      ) : overview.error ? (
        <ErrorBlock error={overview.error} onRetry={() => overview.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {STAT_KEYS.map((k) => {
              const v = overview.data?.[k] ?? 0;
              return (
                <Card key={k}>
                  <CardHeader className="pb-2">
                    <CardDescription>{t(`stats.${k}`)}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {v === 0 ? (
                      <span className="text-sm text-muted-foreground">{tc('noData')}</span>
                    ) : (
                      <span className="text-2xl font-semibold tabular-nums">{formatNumber(v, locale)}</span>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t('statsNote')}</p>
        </>
      )}

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>{t('roadmapTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {ROADMAP.map((r) => (
              <li key={r} className="flex items-center gap-2 text-muted-foreground">
                <span className="size-1.5 rounded-full bg-primary/60" />
                {t(`roadmap.${r}`)}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
