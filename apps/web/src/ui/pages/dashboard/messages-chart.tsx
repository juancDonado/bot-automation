import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyMessages } from '@/domain/metrics';
import { CHART_INK, SERIES } from '@/ui/lib/chart-colors';
import { formatDayLabel, formatNumber } from '@/ui/lib/format';

/** Kit tooltip: dark chip with white text. */
const tooltipStyle = {
  background: 'rgb(var(--primary))',
  border: 'none',
  borderRadius: 8,
  color: 'rgb(var(--primary-foreground))',
  fontSize: 12,
};
const tooltipText = { color: 'rgb(var(--primary-foreground))' };

const BARS = [
  { key: 'inbound', label: 'Recibidos' },
  { key: 'botReplies', label: 'Respondidos por el bot' },
] as const satisfies readonly { key: keyof DailyMessages; label: string }[];

/** Card content: title with the legend at its right, then received vs. bot replies per day on one axis. */
export function MessagesChart({ days }: { days: readonly DailyMessages[] }) {
  const total = days.reduce((sum, day) => sum + day.inbound, 0);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Mensajes por día</h2>
        <ul aria-label="Leyenda" className="flex gap-3.5 text-xs text-muted-foreground">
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
        className="mt-5 h-72 w-full lg:h-auto lg:min-h-[140px] lg:flex-1"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={[...days]}
            barGap={2}
            barCategoryGap="20%"
            margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
          >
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
              cursor={{ fill: 'rgb(var(--muted))' }}
              contentStyle={tooltipStyle}
              itemStyle={tooltipText}
              labelStyle={tooltipText}
              labelFormatter={(day) => formatDayLabel(String(day))}
            />
            {BARS.map((bar, index) => (
              <Bar
                key={bar.key}
                dataKey={bar.key}
                name={bar.label}
                fill={SERIES[index]}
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
