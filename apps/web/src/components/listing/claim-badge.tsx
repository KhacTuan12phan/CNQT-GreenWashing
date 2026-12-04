'use client';

import { CLAIM_TYPES, type ClaimType } from '@cnqt/shared';
import { useTranslations } from 'next-intl';
import { CLAIM_COLORS, claimCode } from '@/lib/claim-style';
import { cn } from '@/lib/utils';

/** Nhãn loại claim: ô màu + mã + tên (không phụ thuộc riêng vào màu). */
export function ClaimTypeBadge({ type, compact = false, className }: { type: ClaimType; compact?: boolean; className?: string }) {
  const t = useTranslations('claimTypes');
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', className)}
      title={t(type)}
    >
      <span className="size-2.5 rounded-sm" style={{ backgroundColor: CLAIM_COLORS[type] }} aria-hidden />
      {claimCode(type)}
      {!compact && <span className="font-normal text-muted-foreground">{t(type)}</span>}
    </span>
  );
}

export function ClaimLegend() {
  const t = useTranslations('claimTypeHints');
  return (
    <ul className="flex flex-wrap gap-2">
      {CLAIM_TYPES.map((ct) => (
        <li key={ct} title={t(ct)}>
          <ClaimTypeBadge type={ct} />
        </li>
      ))}
    </ul>
  );
}
