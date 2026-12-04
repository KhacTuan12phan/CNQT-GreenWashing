'use client';

import { tenantSettingsSchema } from '@cnqt/shared';
import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadingBlock, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldHelp, Input, Label } from '@/components/ui/form-controls';
import { useMe, useUpdateTenant } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';

const DEFAULTS = tenantSettingsSchema.parse({});

export default function TenantSettingsPage() {
  const t = useTranslations('tenantSettings');
  const tc = useTranslations('common');
  const me = useMe();
  const update = useUpdateTenant();
  const toastError = useToastError();
  const [form, setForm] = useState({ name: '', tau: DEFAULTS.tau, costRatio: DEFAULTS.costRatio, lambda: DEFAULTS.lambda, topK: DEFAULTS.topK });

  const tenant = me.data?.tenant;
  useEffect(() => {
    if (!tenant) return;
    const s = { ...DEFAULTS, ...tenant.settings };
    setForm({ name: tenant.name, tau: s.tau, costRatio: s.costRatio, lambda: s.lambda, topK: s.topK });
  }, [tenant]);

  if (!tenant) return <LoadingBlock />;

  const num = (k: 'tau' | 'costRatio' | 'lambda' | 'topK') => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: Number(e.target.value) })),
  });

  return (
    <>
      <PageHeader title={t('title')} description={t('desc')} />
      <Card className="max-w-2xl">
        <CardContent className="pt-5">
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              update.mutate(
                {
                  name: form.name.trim(),
                  settings: { tau: form.tau, costRatio: form.costRatio, lambda: form.lambda, topK: form.topK },
                },
                { onSuccess: () => toast.success(t('saved')), onError: toastError },
              );
            }}
          >
            <Field>
              <Label htmlFor="s-name">{t('name')}</Label>
              <Input id="s-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} minLength={2} required />
            </Field>
            <Field>
              <Label htmlFor="s-tau">{t('tau')}</Label>
              <Input id="s-tau" type="number" step="0.5" min={0} max={100} {...num('tau')} />
              <FieldHelp>{t('tauHelp')}</FieldHelp>
            </Field>
            <Field>
              <Label htmlFor="s-cr">{t('costRatio')}</Label>
              <Input id="s-cr" type="number" step="0.5" min={0.1} {...num('costRatio')} />
              <FieldHelp>{t('costRatioHelp')}</FieldHelp>
            </Field>
            <Field>
              <Label htmlFor="s-l">{t('lambda')}</Label>
              <Input id="s-l" type="number" step="0.01" min={0} max={1} {...num('lambda')} />
              <FieldHelp>{t('lambdaHelp')}</FieldHelp>
            </Field>
            <Field>
              <Label htmlFor="s-k">{t('topK')}</Label>
              <Input id="s-k" type="number" min={1} max={20} {...num('topK')} />
              <FieldHelp>{t('topKHelp')}</FieldHelp>
            </Field>
            <div>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending && <Loader2Icon className="animate-spin" />}
                {update.isPending ? tc('saving') : tc('save')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </>
  );
}
