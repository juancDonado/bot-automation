import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { MetricsOutcomes } from '@/domain/metrics';
import { CHART_INK, SERIES } from '@/ui/lib/chart-colors';
import { formatNumber } from '@/ui/lib/format';

const TITLE = 'Cómo terminan las conversaciones';

/** Fixed order and color per outcome: the color follows the outcome, not its size. */
const OUTCOMES = [
  { key: 'resolvedByBot', label: 'Resueltas por el bot', color: SERIES[0] },
  { key: 'lead', label: 'Terminaron en lead', color: SERIES[1] },
  { key: 'handedOff', label: 'Derivadas a humano', color: SERIES[2] },
] as const satisfies readonly { key: keyof MetricsOutcomes; label: string; color: string }[];

/** Share of each ending. The list beside the ring carries the numbers, so nothing is color-only. */
export function OutcomesChart({ outcomes }: { outcomes: MetricsOutcomes }) {
  const total = OUTCOMES.reduce((sum, outcome) => sum + outcomes[outcome.key], 0);
  const data = OUTCOMES.map((outcome) => ({ ...outcome, value: outcomes[outcome.key] }));

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="h-44 w-44 shrink-0" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              stroke={CHART_INK.surface}
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((outcome) => (
                <Cell key={outcome.key} fill={outcome.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul aria-label={TITLE} className="grid min-w-48 flex-1 gap-3 text-sm">
        {data.map((outcome) => (
          <li key={outcome.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: outcome.color }} aria-hidden />
              {outcome.label}
            </span>
            <span className="font-medium tabular-nums">
              {formatNumber(outcome.value)} · {total === 0 ? 0 : Math.round((outcome.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
