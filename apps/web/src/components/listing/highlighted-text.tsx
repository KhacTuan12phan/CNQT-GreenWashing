'use client';

import type { Claim } from '@cnqt/shared';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { CLAIM_COLORS, claimCode } from '@/lib/claim-style';

/**
 * Hiển thị văn bản với các đoạn claim được tô theo loại. Span chồng lấn (hiếm, khi LLM trả về hai loại
 * cho cùng cụm) được cắt theo ranh giới, đoạn chung mang màu của claim bắt đầu sớm hơn.
 */
export function HighlightedText({ text, claims }: { text: string; claims: Claim[] }) {
  const t = useTranslations('claimTypes');
  const spans = claims
    .filter((c) => c.spanEnd > c.spanStart && c.spanEnd <= text.length)
    .sort((a, b) => a.spanStart - b.spanStart || b.spanEnd - a.spanEnd);

  const parts: { text: string; claim: Claim | null }[] = [];
  let pos = 0;
  for (const c of spans) {
    const start = Math.max(c.spanStart, pos);
    if (start >= c.spanEnd) continue;
    if (start > pos) parts.push({ text: text.slice(pos, start), claim: null });
    parts.push({ text: text.slice(start, c.spanEnd), claim: c });
    pos = c.spanEnd;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos), claim: null });

  return (
    <span className="whitespace-pre-wrap">
      {parts.map((p, i) =>
        p.claim ? (
          <mark
            key={i}
            className="rounded-[3px] px-0.5 text-foreground"
            style={{
              backgroundColor: `${CLAIM_COLORS[p.claim.type]}2e`,
              boxShadow: `inset 0 -2px 0 ${CLAIM_COLORS[p.claim.type]}`,
            }}
            title={`${claimCode(p.claim.type)} · ${t(p.claim.type)}${p.claim.rationale ? ` - ${p.claim.rationale}` : ''}`}
          >
            {p.text}
            <sup className="ml-0.5 text-[10px] font-semibold text-muted-foreground">{claimCode(p.claim.type)}</sup>
          </mark>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </span>
  );
}
