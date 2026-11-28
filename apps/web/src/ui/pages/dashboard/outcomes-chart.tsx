import { useTranslation } from 'react-i18next';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { MetricsOutcomes } from '@/domain/metrics';
import { CHART_INK, SERIES } from '@/ui/lib/chart-colors';
import { formatNumber } from '@/ui/lib/format';

/** Fixed order and color per outcome (as in the mockup): the color follows the outcome, not its size. */
const OUTCOMES = [
  { key: 'resolvedByBot', color: SERIES[2] },
  { key: 'lead', color: SERIES[0] },
  { key: 'handedOff', color: SERIES[1] },
  // Not an outcome of its own, so a neutral color instead of a fourth hue.
  { key: 'other', color: CHART_INK.axis },
] as const satisfies readonly { key: keyof MetricsOutcomes; color: string }[];

function share(value: number, total: number): number {
  return total === 0 ? 0 : Math.round((value / total) * 100);
}

/**
 * Card content: title, the ring with the share solved by the bot in its center, and the list
 * below it with every number, so nothing is color-only.
 */
export function OutcomesChart({ outcomes }: { outcomes: MetricsOutcomes }) {
  const { t } = useTranslation();
  const title = t('dashboard.outcomes.title');
  const total = OUTCOMES.reduce((sum, outcome) => sum + outcomes[outcome.key], 0);
  const data = OUTCOMES.map((outcome) => ({
    ...outcome,
    label: t(`dashboard.outcomes.${outcome.key}`),
    value: outcomes[outcome.key],
  }));

  return (
    <>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{t('dashboard.outcomes.hint')}</p>
      <div className="mt-2.5 flex items-center gap-4">
        <div className="relative h-24 w-24 shrink-0" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                innerRadius="74%"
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
          <span className="absolute inset-0 grid place-items-center text-xl font-semibold tabular-nums">
            {share(outcomes.resolvedByBot, total)}%
          </span>
        </div>
        <ul aria-label={title} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] divide-y text-sm">
          {data.map((outcome) => (
            <li key={outcome.key} className="flex items-center justify-between gap-3 py-1" title={outcome.label}>
              {/* One line per outcome: a long label is cut, never wrapped (the title keeps it whole). */}
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: outcome.color }} aria-hidden />
                <span className="min-w-0 truncate">{outcome.label}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                {formatNumber(outcome.value)} · {share(outcome.value, total)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
