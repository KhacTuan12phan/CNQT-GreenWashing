'use client';

import { ArrowLeftIcon, LeafIcon, Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { z } from 'zod';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Label } from '@/components/ui/form-controls';
import { useRouter } from '@/i18n/navigation';
import { getSupabaseBrowser } from '@/lib/supabase/client';

function LoginForm() {
  const t = useTranslations('login');
  const tc = useTranslations('common');
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(params.get('error') === 'callback' ? t('callbackError') : null);

  async function onSendCode(e: React.FormEvent) {
    e.preventDefault();
    const parsed = z.email().safeParse(email.trim());
    if (!parsed.success) return setError(t('invalidEmail'));
    setPending(true);
    setError(null);
    setResent(false);
    const { error: err } = await getSupabaseBrowser().auth.signInWithOtp({
      email: parsed.data,
    });
    setPending(false);
    if (err) setError(err.message);
    else {
      setSentTo(parsed.data);
      setCode('');
    }
  }

  async function onVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!sentTo) return;
    const token = code.replace(/\D/g, '');
    if (token.length !== 6) return setError(t('invalidCode'));
    setPending(true);
    setError(null);
    const { error: err } = await getSupabaseBrowser().auth.verifyOtp({
      email: sentTo,
      token,
      type: 'email',
    });
    if (err) {
      setPending(false);
      setError(err.message);
      return;
    }
    router.replace('/dashboard');
    router.refresh();
  }

  async function onResend() {
    if (!sentTo || resending) return;
    setResending(true);
    setError(null);
    setResent(false);
    const { error: err } = await getSupabaseBrowser().auth.signInWithOtp({
      email: sentTo,
    });
    setResending(false);
    if (err) setError(err.message);
    else setResent(true);
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="pb-5">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <LeafIcon className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">{tc('appName')}</span>
        </div>
        <CardTitle className="text-xl font-semibold">{sentTo ? t('verifyTitle') : t('title')}</CardTitle>
        {sentTo && <CardDescription>{t('verifyDesc', { email: sentTo })}</CardDescription>}
      </CardHeader>
      <CardContent>
        {sentTo ? (
          <form onSubmit={onVerifyCode} className="grid gap-4" noValidate>
            <Field>
              <Label htmlFor="otp">{t('code')}</Label>
              <Input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="text-center font-mono text-lg tracking-[0.4em]"
                required
              />
            </Field>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {resent && <p className="text-xs text-muted-foreground">{t('resent')}</p>}
            <Button type="submit" disabled={pending || code.length !== 6} className="w-full">
              {pending && <Loader2Icon className="animate-spin" />}
              {pending ? t('verifying') : t('verify')}
            </Button>
            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSentTo(null);
                  setCode('');
                  setError(null);
                  setResent(false);
                }}
                className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <ArrowLeftIcon className="size-3.5" /> {t('changeEmail')}
              </button>
              <button
                type="button"
                disabled={resending}
                onClick={onResend}
                className="cursor-pointer font-medium text-foreground hover:underline disabled:opacity-50"
              >
                {resending ? t('sending') : t('resend')}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={onSendCode} className="grid gap-4" noValidate>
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
            <Button type="submit" disabled={pending} className="w-full">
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
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background p-6">
      <Suspense>
        <LoginForm />
      </Suspense>
      <LocaleSwitcher />
    </main>
  );
}
