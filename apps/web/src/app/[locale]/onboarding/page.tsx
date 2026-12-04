'use client';

import { TENANT_TYPES, type TenantType } from '@cnqt/shared';
import { Building2Icon, Loader2Icon, ScaleIcon, ShirtIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { LoadingBlock } from '@/components/common';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Label } from '@/components/ui/form-controls';
import { useRouter } from '@/i18n/navigation';
import { useMe, useOnboarding } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';
import { cn } from '@/lib/utils';

const ICONS: Record<TenantType, typeof Building2Icon> = {
  marketplace: Building2Icon,
  brand: ShirtIcon,
  regulator: ScaleIcon,
};

export default function OnboardingPage() {
  const t = useTranslations('onboarding');
  const router = useRouter();
  const me = useMe();
  const { create, joinDemo } = useOnboarding();
  const toastError = useToastError();
  const [name, setName] = useState('');
  const [type, setType] = useState<TenantType>('marketplace');

  useEffect(() => {
    if (me.data?.tenant) router.replace('/dashboard');
  }, [me.data, router]);

  if (me.isLoading || me.data?.tenant) return <LoadingBlock />;

  const done = () => router.replace('/dashboard');

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 p-6">
      <div className="flex justify-end">
        <LocaleSwitcher />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t('title')}</CardTitle>
          <CardDescription>{t('subtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate({ name: name.trim(), type }, { onSuccess: done, onError: toastError });
            }}
          >
            <Field>
              <Label htmlFor="name">{t('name')}</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('namePlaceholder')}
                minLength={2}
                maxLength={120}
                required
              />
            </Field>
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-sm font-medium">{t('type')}</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {TENANT_TYPES.map((tt) => {
                  const Icon = ICONS[tt];
                  return (
                    <label
                      key={tt}
                      className={cn(
                        'cursor-pointer rounded-lg border p-3 text-sm transition-colors',
                        type === tt ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted',
                      )}
                    >
                      <input
                        type="radio"
                        name="type"
                        value={tt}
                        checked={type === tt}
                        onChange={() => setType(tt)}
                        className="sr-only"
                      />
                      <Icon className="mb-2 size-5 text-primary" />
                      <div className="font-medium">{t(`types.${tt}`)}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{t(`typeDesc.${tt}`)}</div>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <Button type="submit" disabled={create.isPending || name.trim().length < 2}>
              {create.isPending && <Loader2Icon className="animate-spin" />}
              {t('create')}
            </Button>
          </form>

          {me.data?.demoJoinAllowed && (
            <div className="mt-6 border-t pt-6">
              <p className="mb-1 text-sm font-medium">{t('joinDemo')}</p>
              <p className="mb-3 text-xs text-muted-foreground">{t('joinDemoDesc')}</p>
              <div className="flex flex-wrap gap-2">
                {TENANT_TYPES.map((tt) => (
                  <Button
                    key={tt}
                    variant="outline"
                    size="sm"
                    disabled={joinDemo.isPending}
                    onClick={() => joinDemo.mutate(tt, { onSuccess: done, onError: toastError })}
                  >
                    {t(`types.${tt}`)}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
