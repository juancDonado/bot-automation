import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyMessages } from '@/domain/metrics';
import { CHART_INK, SERIES, SERIES_END } from '@/ui/lib/chart-colors';
import { formatDayLabel, formatNumber } from '@/ui/lib/format';

const tooltipStyle = {
  background: 'rgb(var(--bg))',
  border: '1px solid rgb(var(--line))',
  borderRadius: 8,
  color: 'rgb(var(--text))',
  fontSize: 12,
};

const BARS = [
  { key: 'inbound', label: 'Recibidos' },
  { key: 'botReplies', label: 'Respondidos por el bot' },
] as const satisfies readonly { key: keyof DailyMessages; label: string }[];

/** Card content: title with the legend at its right, then received vs. bot replies per day on one axis. */
export function MessagesChart({ days }: { days: readonly DailyMessages[] }) {
  // React ids carry colons, which break `url(#…)` references.
  const gradientId = `bars${useId().replace(/:/g, '')}`;
  const total = days.reduce((sum, day) => sum + day.inbound, 0);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Mensajes por día</h2>
        <ul aria-label="Leyenda" className="flex gap-3.5 text-xs text-muted">
          {BARS.map((bar, index) => (
            <li key={bar.key} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: SERIES[index] }} aria-hidden />
              {bar.label}
            </li>
          ))}
        </ul>
      </div>
      <div
        role="img"
        aria-label={`Mensajes por día: ${formatNumber(total)} recibidos en ${days.length} días`}
        className="mt-3.5 h-64 w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={[...days]} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <defs>
              {BARS.map((bar, index) => (
                <linearGradient key={bar.key} id={`${gradientId}-${index}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES[index]} />
                  <stop offset="100%" stopColor={SERIES_END[index]} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke={CHART_INK.grid} strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="day"
              tickFormatter={formatDayLabel}
              tick={{ fill: CHART_INK.axis, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: CHART_INK.grid }}
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: CHART_INK.axis, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgb(var(--line) / 0.35)' }}
              contentStyle={tooltipStyle}
              labelFormatter={(day) => formatDayLabel(String(day))}
            />
            {BARS.map((bar, index) => (
              <Bar
                key={bar.key}
                dataKey={bar.key}
                name={bar.label}
                fill={`url(#${gradientId}-${index})`}
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
