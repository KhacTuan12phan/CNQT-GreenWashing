'use client';

import type { FiberAnalysis } from '@cnqt/shared';
import { useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FIBER_COLORS, FIBER_OTHER } from '@/lib/claim-style';

type Component = FiberAnalysis['components'][number];

/**
 * Cột ngang xếp chồng: mỗi hàng là một phần sản phẩm (vỏ/lót/… hoặc toàn sản phẩm), mỗi đoạn là một
 * thành phần (sợi + thuộc tính). Màu gán theo thứ tự xuất hiện của thành phần, cố định giữa các hàng.
 * Thành phần không ghi % không vẽ được — bảng bên dưới luôn liệt kê đầy đủ (table view).
 */
export function FiberChart({ fibers }: { fibers: FiberAnalysis }) {
  const t = useTranslations('listing');
  const withShare = fibers.components.filter((c) => c.sharePct !== null);
  if (withShare.length === 0) return null;

  const label = (c: Component) =>
    [
      c.fiber,
      c.isRecycled ? t('flags.recycled') : null,
      c.isOrganic ? t('flags.organic') : null,
      c.bambooMarketing ? t('flags.bamboo') : null,
    ]
      .filter(Boolean)
      .join(' · ');

  const series: string[] = [];
  for (const c of withShare) if (!series.includes(label(c))) series.push(label(c));
  const color = (s: string) => FIBER_COLORS[series.indexOf(s)] ?? FIBER_OTHER;

  const parts = [...new Set(withShare.map((c) => c.part))];
  const rows = parts.map((part) => {
    const row: Record<string, string | number> = { part: t(`parts.${part ?? 'all'}`) };
    for (const c of withShare.filter((x) => x.part === part)) {
      const k = label(c);
      row[k] = (Number(row[k]) || 0) + (c.sharePct ?? 0);
    }
    return row;
  });
  const max = Math.max(100, ...fibers.totals.map((x) => x.total));

  return (
    <figure aria-label={t('fiberChartLabel')} className="w-full">
      <div style={{ height: rows.length * 44 + 72 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }} barCategoryGap={10}>
            <CartesianGrid horizontal={false} stroke="#e7e7e7" />
            <XAxis
              type="number"
              domain={[0, max]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v: number) => `${v}%`}
              tick={{ fill: '#666666', fontSize: 12 }}
              axisLine={{ stroke: '#c2c2c2' }}
              tickLine={false}
            />
            <YAxis type="category" dataKey="part" width={110} tick={{ fill: '#666666', fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
              formatter={(v, name) => [`${v}%`, name]}
              contentStyle={{ borderRadius: 8, fontSize: 12 }}
            />
            <Legend wrapperStyle={{ fontSize: 12, color: '#666666' }} iconType="square" />
            {series.map((s) => (
              <Bar key={s} dataKey={s} stackId="f" fill={color(s)} stroke="#ffffff" strokeWidth={2} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
