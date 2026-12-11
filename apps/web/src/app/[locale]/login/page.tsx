'use client';

import { ArrowLeftIcon, ArrowRightIcon, Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { AuditScene } from '@/components/auth/audit-scene';
import { OTP_LENGTH, OtpInput } from '@/components/auth/otp-input';
import { CnqtMark, CnqtWordmark, LEAF_COLORS, MEMBER_LETTERS } from '@/components/brand/cnqt-logo';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { useRouter } from '@/i18n/navigation';
import { getSupabaseBrowser } from '@/lib/supabase/client';

/** Bốn tông xanh tối cho logo lớn xoay chậm phía sau nửa trái. */
const BACKDROP_COLORS = ['#183B26', '#15331F', '#1B402A', '#142E1D'];

function BrandPanel() {
  const t = useTranslations('login.brand');
  const tc = useTranslations('common');

  return (
    <section className="relative isolate flex flex-col gap-6 overflow-hidden bg-forest px-6 py-7 text-paper sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:gap-8 lg:px-14 lg:py-11">
      <CnqtMark
        size={900}
        colors={BACKDROP_COLORS}
        ribColor="var(--color-forest)"
        className="pointer-events-none absolute -right-[340px] -bottom-[360px] -z-10 motion-safe:animate-turn"
      />

      <CnqtWordmark tagline={tc('auditTagline')} />

      <div className="hidden flex-1 items-center justify-center lg:flex">
        <AuditScene />
      </div>

      <div>
        <p className="max-w-[560px] font-serif text-[30px] leading-[1.12] font-normal tracking-[-0.02em] sm:text-[38px] lg:text-[44px]">
          {t.rich('slogan', {
            mark: (chunks) => (
              <mark
                className="rounded-[2px_5px_3px_6px] bg-highlight px-1.5 text-ink [box-decoration-break:clone]"
                style={{ WebkitBoxDecorationBreak: 'clone' }}
              >
                {chunks}
              </mark>
            ),
          })}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-forest-text">
          <ol aria-label={t('membersLabel')} className="flex items-center gap-4">
            {MEMBER_LETTERS.map((letter, i) => (
              <li key={letter} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2" style={{ backgroundColor: LEAF_COLORS[i] }} />
                <span className="font-serif text-[20px] leading-none text-paper italic">{letter}</span>
              </li>
            ))}
          </ol>
          <p>{t('membersNote')}</p>
        </div>
      </div>
    </section>
  );
}

function PrimaryButton({ pending, disabled, children }: { pending: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="group inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-moss text-[15px] font-medium text-white transition-colors enabled:hover:bg-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending && <Loader2Icon className="size-4 animate-spin" aria-hidden />}
      {children}
      {!pending && (
        <ArrowRightIcon
          className="size-4 transition-transform group-enabled:group-hover:translate-x-0.5"
          aria-hidden
        />
      )}
    </button>
  );
}

function LoginForm() {
  const t = useTranslations('login');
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
    if (token.length < OTP_LENGTH) return setError(t('invalidCode'));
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

  const errorText = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  return (
    <div className="w-full max-w-[400px]">
      <CnqtMark size={44} ribColor="var(--color-paper)" animateFrom={150} className="mb-8 hidden lg:block" />

      <div key={sentTo ? 'verify' : 'email'} className="motion-safe:animate-rise">
        <p className="flex items-center gap-3 text-[13px] text-muted-1">
          <span aria-hidden className="h-px w-6 bg-moss" />
          {sentTo ? t('step2') : t('step1')}
        </p>
        <h1 className="mt-5 font-serif text-[44px] leading-[1.02] font-normal tracking-[-0.025em] text-ink sm:text-[52px]">
          {sentTo ? t('verifyTitle') : t('title')}
        </h1>
        <p className="mt-4 text-[15px] leading-[1.6] text-body-2">
          {sentTo
            ? t.rich('verifyDesc', {
                email: sentTo,
                b: (chunks) => <strong className="font-medium break-words text-ink">{chunks}</strong>,
              })
            : t('subtitle')}
        </p>
      </div>

      {sentTo ? (
        <form onSubmit={onVerifyCode} className="mt-9 flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2">
            <label htmlFor="otp" className="text-[13px] font-medium text-ink">
              {t('code')}
            </label>
            <OtpInput id="otp" value={code} onChange={setCode} invalid={!!error} autoFocus />
          </div>
          {errorText}
          {resent && <p className="text-[13px] text-moss">{t('resent')}</p>}
          <PrimaryButton pending={pending} disabled={code.length < OTP_LENGTH}>
            {pending ? t('verifying') : t('verify')}
          </PrimaryButton>
          <div className="flex items-center justify-between text-[13px]">
            <button
              type="button"
              onClick={() => {
                setSentTo(null);
                setCode('');
                setError(null);
                setResent(false);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 text-muted-1 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> {t('changeEmail')}
            </button>
            <button
              type="button"
              disabled={resending}
              onClick={onResend}
              className="cursor-pointer font-medium text-moss underline decoration-1 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss disabled:opacity-50"
            >
              {resending ? t('sending') : t('resend')}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={onSendCode} className="mt-9 flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className="text-[13px] font-medium text-ink">
              {t('email')}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('emailPlaceholder')}
              aria-invalid={!!error || undefined}
              required
              className="h-12 w-full rounded-[4px] border border-line-2 bg-white px-4 text-base text-ink transition-[border-color,box-shadow] outline-none placeholder:text-muted-2 focus:border-moss focus:ring-[3px] focus:ring-highlight/70"
            />
          </div>
          {errorText}
          <PrimaryButton pending={pending}>{pending ? t('sending') : t('submit')}</PrimaryButton>
          <p className="text-[13px] leading-[1.6] text-muted-1">{t('noPassword')}</p>
        </form>
      )}
    </div>
  );
}

export default function LoginPage() {
  const t = useTranslations('login.brand');

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-paper lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-rows-1">
      <BrandPanel />
      <section className="flex flex-col px-6 pt-12 pb-8 sm:px-10 lg:px-16">
        <div className="flex flex-1 items-center justify-center">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
        <footer className="mx-auto mt-12 flex w-full max-w-[400px] items-center justify-between gap-4 border-t border-line pt-5">
          <LocaleSwitcher variant="paper" />
          <p className="text-right text-xs text-muted-2">{t('footer')}</p>
        </footer>
      </section>
    </main>
  );
}
