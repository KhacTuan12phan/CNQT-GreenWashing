'use client';

import type { ClaimType } from '@cnqt/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CnqtStamp } from '@/components/brand/cnqt-logo';
import { claimCode } from '@/lib/claim-style';
import { cn } from '@/lib/utils';

/** Thời gian mỗi tuyên bố mẫu: phải khớp --animate-progress trong globals.css. */
const CLAIM_DURATION_MS = 6500;

const ITEMS: { key: 'a' | 'b' | 'c'; type: ClaimType; specificity: number }[] = [
  { key: 'a', type: 'C1_generic', specificity: 0.1 },
  { key: 'b', type: 'C4_climate', specificity: 0.3 },
  { key: 'c', type: 'C6_collection', specificity: 0.2 },
];

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/** Cảnh "đang thẩm định": ba tuyên bố mẫu lần lượt được tô, ghi chú tay và đóng dấu. */
export function AuditScene() {
  const t = useTranslations('login.scene');
  const tc = useTranslations('claimTypes');
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % ITEMS.length), CLAIM_DURATION_MS);
    return () => window.clearTimeout(id);
  }, [index, reduced]);

  const item = ITEMS[index]!;
  const k = item.key;

  return (
    <figure aria-label={t('regionLabel')} className="w-full max-w-[480px]">
      <div className="flex items-center justify-between text-[13px] text-forest-text">
        <span className="flex items-center gap-2.5">
          <span className="relative flex size-2">
            <span className="absolute inset-0 rounded-full bg-highlight opacity-60 motion-safe:animate-ping" />
            <span className="relative size-2 rounded-full bg-highlight" />
          </span>
          {t('live')}
        </span>
        <span className="tabular-nums">{t('counter', { n: index + 1, total: ITEMS.length })}</span>
      </div>

      <div className="relative mt-6">
        <div
          aria-hidden
          className="absolute inset-0 rounded-[4px] bg-paper/10"
          style={{ transform: 'translate(16px, 16px) rotate(3deg)' }}
        />
        <div
          aria-hidden
          className="absolute inset-0 rounded-[4px] bg-paper/25"
          style={{ transform: 'translate(8px, 8px) rotate(1.2deg)' }}
        />

        <article
          key={k}
          className="relative -rotate-[1.2deg] rounded-[4px] bg-paper px-8 pt-7 pb-6 text-ink"
        >
          <div className="flex justify-between text-xs text-muted-1 motion-safe:animate-rise">
            <span>{t('label')}</span>
            <span className="tracking-[0.04em]">{t(`items.${k}.code`)}</span>
          </div>
          <p className="mt-3 text-[13px] font-medium motion-safe:animate-rise" style={{ animationDelay: '80ms' }}>
            {t(`items.${k}.product`)}
          </p>
          <blockquote
            className="mt-3 font-serif text-[30px] leading-[1.3] motion-safe:animate-rise"
            style={{ animationDelay: '160ms' }}
          >
            “{t(`items.${k}.before`)}
            <mark
              className="rounded-[2px_5px_3px_6px] bg-transparent bg-no-repeat px-1 text-ink [box-decoration-break:clone] motion-safe:animate-sweep"
              style={{
                backgroundImage: 'linear-gradient(var(--color-highlight), var(--color-highlight))',
                backgroundSize: '100% 100%',
                WebkitBoxDecorationBreak: 'clone',
                animationDelay: '700ms',
              }}
            >
              {t(`items.${k}.mark`)}
            </mark>
            {t(`items.${k}.after`)}”
          </blockquote>

          <div className="mt-2 flex items-end gap-1.5 pl-10 text-red-pen">
            <svg
              width="38"
              height="30"
              viewBox="0 0 34 26"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
              aria-hidden
            >
              <path
                d="M31 22.5C21 23.5 9.5 19 6.2 4.2"
                pathLength={1}
                strokeDasharray="1"
                className="motion-safe:animate-draw"
                style={{ animationDelay: '1500ms' }}
              />
              <path
                d="M2.4 8.2 6.1 3.4l4.1 4.3"
                pathLength={1}
                strokeDasharray="1"
                className="motion-safe:animate-draw"
                style={{ animationDelay: '1950ms' }}
              />
            </svg>
            <div className="-rotate-2">
              <p
                className="max-w-[240px] font-hand text-[25px] leading-[1.15] motion-safe:animate-rise"
                style={{ animationDelay: '2100ms' }}
              >
                {t(`items.${k}.note`)}
              </p>
            </div>
          </div>

          <div
            className="mt-6 flex items-center gap-2 border-t border-line pt-4 text-xs text-muted-1 motion-safe:animate-rise"
            style={{ animationDelay: '240ms' }}
          >
            <span>
              {claimCode(item.type)} · {tc(item.type)}
            </span>
            <span aria-hidden>·</span>
            <span>{t('specificity')}</span>
            <span className="relative h-1 w-10 bg-line" aria-hidden>
              <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${item.specificity * 100}%` }} />
            </span>
          </div>

          <div aria-hidden className="absolute right-7 bottom-3 -rotate-12">
            <div
              className="text-red-pen opacity-90 mix-blend-multiply motion-safe:animate-stamp"
              style={{ animationDelay: '2700ms' }}
            >
              <CnqtStamp ring={t('stamp')} className="size-28" />
            </div>
          </div>
        </article>
      </div>

      <div className="mt-10 flex gap-2">
        {ITEMS.map((it, i) => (
          <button
            key={it.key}
            type="button"
            aria-label={t('goTo', { n: i + 1 })}
            aria-current={i === index ? 'true' : undefined}
            onClick={() => setIndex(i)}
            className="group flex h-5 flex-1 cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight"
          >
            <span className="relative block h-[3px] w-full overflow-hidden bg-forest-line transition-colors group-hover:bg-[#335a40]">
              <span
                // đổi key để thanh đang chạy bắt đầu lại từ 0 mỗi khi chuyển tuyên bố
                key={i === index ? `run-${index}` : 'idle'}
                className={cn(
                  'absolute inset-0 origin-left bg-highlight',
                  i > index && 'scale-x-0',
                  i === index && 'motion-safe:animate-progress',
                )}
              />
            </span>
          </button>
        ))}
      </div>
    </figure>
  );
}
