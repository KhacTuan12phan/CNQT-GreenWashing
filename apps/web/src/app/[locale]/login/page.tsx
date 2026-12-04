'use client';

import { Loader2Icon, MailCheckIcon, LeafIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { z } from 'zod';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Label } from '@/components/ui/form-controls';
import { getSupabaseBrowser } from '@/lib/supabase/client';

function LoginForm() {
  const t = useTranslations('login');
  const tc = useTranslations('common');
  const locale = useLocale();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(params.get('error') === 'callback' ? t('callbackError') : null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = z.email().safeParse(email.trim());
    if (!parsed.success) return setError(t('invalidEmail'));
    setPending(true);
    setError(null);
    const { error: err } = await getSupabaseBrowser().auth.signInWithOtp({
      email: parsed.data,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?locale=${locale}` },
    });
    setPending(false);
    if (err) setError(err.message);
    else setSentTo(parsed.data);
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <div className="mb-2 flex items-center gap-2 text-primary">
          <LeafIcon className="size-5" />
          <span className="text-sm font-semibold">{tc('appName')}</span>
        </div>
        <CardTitle className="text-xl">{sentTo ? t('sentTitle') : t('title')}</CardTitle>
        <CardDescription>{sentTo ? t('sentDesc', { email: sentTo }) : t('subtitle')}</CardDescription>
      </CardHeader>
      <CardContent>
        {sentTo ? (
          <div className="flex justify-center py-4 text-primary">
            <MailCheckIcon className="size-10" />
          </div>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <Field>
              <Label htmlFor="email">{t('email')}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </Field>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={pending}>
              {pending && <Loader2Icon className="animate-spin" />}
              {pending ? t('sending') : t('submit')}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  const tc = useTranslations('common');
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-gradient-to-b from-secondary/60 to-background p-6">
      <LocaleSwitcher />
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="max-w-sm text-center text-xs text-muted-foreground">{tc('responsibleNote')}</p>
    </main>
  );
}
