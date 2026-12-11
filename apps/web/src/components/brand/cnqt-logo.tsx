import { useId, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Logo CNQT: bốn chiếc lá mọc từ cùng một hạt. Mỗi lá là một thành viên, đọc theo chiều kim đồng hồ
 * từ góc trên trái là C, N, Q, T. Các lá hơi lệch trục nên cả cụm trông như chong chóng.
 */
export const LEAF_COLORS = ['#C6F432', '#8FD14F', '#4CB860', '#2F8A45'] as const;
export const MEMBER_LETTERS = ['C', 'N', 'Q', 'T'] as const;

const LEAVES = [
  // C · trên trái
  { leaf: 'M22 22C25.1 13 19 6.3 9.4 8C9.2 17.4 15.1 24.1 22 22Z', rib: 'M20.1 19.7L12.9 11.9' },
  // N · trên phải
  { leaf: 'M26 22C35 25.1 41.7 19 40 9.4C30.6 9.2 23.9 15.1 26 22Z', rib: 'M28.3 20.1L36.1 12.9' },
  // Q · dưới phải
  { leaf: 'M26 26C22.9 35 29 41.7 38.6 40C38.8 30.6 32.9 23.9 26 26Z', rib: 'M27.9 28.3L35.1 36.1' },
  // T · dưới trái
  { leaf: 'M22 26C13 22.9 6.3 29 8 38.6C17.4 38.8 24.1 32.9 22 26Z', rib: 'M19.7 27.9L11.9 35.1' },
] as const;

function ribWidth(size: number) {
  if (size <= 24) return 2.2;
  if (size <= 40) return 1.6;
  return 1.3;
}

/** Bốn lá + hạt, dùng chung cho CnqtMark và con dấu. */
function Leaves({
  colors,
  ribColor,
  strokeWidth,
  animateFrom,
}: {
  colors: readonly string[];
  ribColor: string;
  strokeWidth: number;
  animateFrom?: number;
}) {
  const color = (i: number) => colors[i % colors.length] ?? 'currentColor';
  const anim = (i: number): { className?: string; style?: CSSProperties } =>
    animateFrom === undefined
      ? {}
      : {
          className: 'motion-safe:animate-leaf-in',
          style: {
            transformBox: 'view-box',
            transformOrigin: '24px 24px',
            animationDelay: `${animateFrom + i * 110}ms`,
          },
        };

  return (
    <>
      {LEAVES.map((l, i) => (
        <g key={i} {...anim(i)}>
          <path d={l.leaf} fill={color(i)} />
          <path d={l.rib} stroke={ribColor} strokeWidth={strokeWidth} strokeLinecap="round" fill="none" />
        </g>
      ))}
      <circle cx="24" cy="24" r="1.9" fill={color(0)} {...anim(LEAVES.length)} />
    </>
  );
}

export function CnqtMark({
  size = 24,
  colors = LEAF_COLORS,
  ribColor = 'var(--color-forest)',
  title,
  animateFrom,
  className,
}: {
  size?: number;
  colors?: readonly string[];
  ribColor?: string;
  title?: string;
  /** Độ trễ (ms) trước khi 4 lá bung lần lượt; bỏ trống thì không có hiệu ứng. */
  animateFrom?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={cn('shrink-0', className)}
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      <Leaves colors={colors} ribColor={ribColor} strokeWidth={ribWidth(size)} animateFrom={animateFrom} />
    </svg>
  );
}

export function CnqtWordmark({ tagline, ribColor = 'var(--color-forest)' }: { tagline: string; ribColor?: string }) {
  return (
    <div className="flex items-center gap-3">
      <CnqtMark size={34} ribColor={ribColor} />
      <div className="flex flex-col leading-tight">
        <span className="font-semibold tracking-[0.02em] text-paper">CNQT</span>
        <span className="font-serif text-[15px] text-forest-text italic">{tagline}</span>
      </div>
    </div>
  );
}

const STAMP_RADIUS = 45;

/** Con dấu "đã thẩm định": màu theo currentColor, chữ chạy vòng theo chiều kim đồng hồ từ hướng 9 giờ. */
export function CnqtStamp({ ring, className }: { ring: string; className?: string }) {
  const ringId = `cnqt-stamp-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden>
      <defs>
        <path id={ringId} d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0" />
      </defs>
      <circle cx="60" cy="60" r="56" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="60" cy="60" r="35" stroke="currentColor" strokeWidth="1.2" />
      <text fill="currentColor" fontFamily="var(--font-be-vietnam-pro), sans-serif" fontWeight={600} fontSize={11}>
        <textPath
          href={`#${ringId}`}
          textLength={2 * Math.PI * STAMP_RADIUS - 4}
          lengthAdjust="spacing"
        >
          {ring}
        </textPath>
      </text>
      <g transform="translate(36 36)">
        <Leaves colors={['currentColor']} ribColor="var(--color-paper)" strokeWidth={2} />
      </g>
    </svg>
  );
}
