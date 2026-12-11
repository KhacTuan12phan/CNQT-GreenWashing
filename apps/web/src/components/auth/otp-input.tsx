'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

const MIN_CELLS = 6;
const MAX_LENGTH = 10;

/**
 * Ô nhập mã xác thực tách từng chữ số. Bên dưới là MỘT <input> thật (trong suốt, phủ kín dãy ô) nên gõ,
 * dán, tự điền mã (one-time-code) và trình đọc màn hình vẫn hoạt động như ô thường; dãy ô chỉ để hiển thị.
 */
export function OtpInput({
  id,
  value,
  onChange,
  invalid,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  // Mặc định 6 ô; khi đã đủ 6 số thì thêm 1 ô cho mã dài hơn, tối đa 10.
  const cells = value.length >= MIN_CELLS ? Math.min(value.length + 1, MAX_LENGTH) : MIN_CELLS;
  const activeIndex = Math.min(value.length, cells - 1);

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={MAX_LENGTH}
        autoFocus={autoFocus}
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, MAX_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="absolute inset-0 z-10 h-full w-full cursor-text text-base opacity-0"
      />
      <div aria-hidden className="flex gap-2">
        {Array.from({ length: cells }, (_, i) => {
          const digit = value[i];
          const active = focused && i === activeIndex;
          return (
            <div
              key={i}
              className={cn(
                'flex h-14 min-w-0 flex-1 items-center justify-center rounded-[4px] border bg-white font-serif text-[28px] text-ink tabular-nums transition-[border-color,box-shadow]',
                active
                  ? 'border-moss ring-[3px] ring-highlight/70'
                  : invalid
                    ? 'border-destructive/60'
                    : digit
                      ? 'border-ink/35'
                      : 'border-line-2',
              )}
            >
              {digit ?? (active && <span className="h-7 w-px bg-ink motion-safe:animate-caret" />)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
