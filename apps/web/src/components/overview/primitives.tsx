'use client';

import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import {
  ASSESSMENT_COLOR,
  type Assessment,
  type DistributionSegment,
  type Snippet,
} from '@/lib/claim-insights';
import { cn } from '@/lib/utils';

/** Nhãn đánh giá: ô vuông nhỏ + chữ cùng màu (không chỉ dựa vào màu). */
export function AssessmentLabel({ assessment, className }: { assessment: Assessment; className?: string }) {
  const t = useTranslations('dashboard.assessments');
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', className)}
      style={{ color: ASSESSMENT_COLOR[assessment] }}
    >
      <span className="size-1.5 shrink-0 bg-current" aria-hidden />
      {t(assessment)}
    </span>
  );
}

/** Đã thẩm định: màu đặc. Sơ bộ: sọc chéo cùng màu (ngoại lệ duy nhất được dùng gradient). */
export function segmentStyle(assessment: Assessment, verified: boolean): CSSProperties {
  const c = ASSESSMENT_COLOR[assessment];
  return verified
    ? { backgroundColor: c }
    : {
        backgroundImage: `repeating-linear-gradient(-45deg, ${c} 0 2px, transparent 2px 5px)`,
        border: `1px solid ${c}`,
      };
}

export function DistributionBar({
  segments,
  label,
  className,
}: {
  segments: DistributionSegment[];
  label: string;
  className?: string;
}) {
  const total = segments.reduce((n, s) => n + s.count, 0);
  if (total === 0) {
    return (
      <div
        className={cn('h-2.5 border border-dashed border-dash', className)}
        role="img"
        aria-label={label}
      />
    );
  }
  return (
    <div className={cn('flex h-2.5 w-full gap-0.5', className)} role="img" aria-label={label}>
      {segments.map((s) => (
        <span
          key={`${s.assessment}-${s.verified}`}
          className="h-full min-w-[3px]"
          style={{ flex: `${s.count} 1 0`, ...segmentStyle(s.assessment, s.verified) }}
        />
      ))}
    </div>
  );
}

/** Trích câu chứa tuyên bố, cụm được phát hiện tô bút dạ quang. */
export function ClaimQuote({ snippet }: { snippet: Snippet }) {
  return (
    <>
      “{snippet.before}
      <mark className="rounded-[2px_5px_3px_6px] bg-highlight px-1 text-inherit [box-decoration-break:clone]">
        {snippet.mark}
      </mark>
      {snippet.after}”
    </>
  );
}

export function SectionTitle({
  id,
  children,
  className,
}: {
  id?: string;
  children: string;
  className?: string;
}) {
  return (
    <h2
      id={id}
      className={cn(
        'font-serif text-[28px] leading-[1.15] font-normal tracking-[-0.015em] text-ink',
        className,
      )}
    >
      {children}
    </h2>
  );
}

/** Mũi tên cong nét bút đỏ chỉ ngược lên cụm từ được tô. */
export function PenArrow({ className }: { className?: string }) {
  return (
    <svg
      width="34"
      height="26"
      viewBox="0 0 34 26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M31 22.5C21 23.5 9.5 19 6.2 4.2" />
      <path d="M2.4 8.2 6.1 3.4l4.1 4.3" />
    </svg>
  );
}
