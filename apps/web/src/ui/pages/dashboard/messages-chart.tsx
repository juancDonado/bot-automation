import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyMessages } from '@/domain/metrics';
import { CHART_INK, SERIES } from '@/ui/lib/chart-colors';
import { formatDayLabel, formatNumber } from '@/ui/lib/format';

const tooltipStyle = {
  background: 'rgb(var(--bg))',
  border: '1px solid rgb(var(--line))',
  borderRadius: 8,
  color: 'rgb(var(--text))',
  fontSize: 12,
};

/** Messages received and bot replies per day, on one shared axis. */
export function MessagesChart({ days }: { days: readonly DailyMessages[] }) {
  const total = days.reduce((sum, day) => sum + day.inbound, 0);
  return (
    <div
      role="img"
      aria-label={`Mensajes por día: ${formatNumber(total)} recibidos en ${days.length} días`}
      className="h-72 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={[...days]} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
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
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: CHART_INK.axis }} />
          <Bar dataKey="inbound" name="Recibidos" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar dataKey="botReplies" name="Respuestas del bot" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
