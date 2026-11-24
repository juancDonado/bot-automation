import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { MetricsOutcomes } from '@/domain/metrics';
import { CHART_INK, SERIES } from '@/ui/lib/chart-colors';
import { formatNumber } from '@/ui/lib/format';

const TITLE = 'Cómo terminan las conversaciones';

/** Fixed order and color per outcome (as in the mockup): the color follows the outcome, not its size. */
const OUTCOMES = [
  { key: 'resolvedByBot', label: 'Resueltas por el bot', color: SERIES[2] },
  { key: 'lead', label: 'Terminaron en lead', color: SERIES[0] },
  { key: 'handedOff', label: 'Derivadas a humano', color: SERIES[1] },
  // Not an outcome of its own, so a neutral color instead of a fourth hue.
  { key: 'other', label: 'Agente o sin respuesta del bot', color: CHART_INK.axis },
] as const satisfies readonly { key: keyof MetricsOutcomes; label: string; color: string }[];

function share(value: number, total: number): number {
  return total === 0 ? 0 : Math.round((value / total) * 100);
}

/**
 * Card content: title, the ring with the share solved by the bot in its center, and the list
 * below it with every number, so nothing is color-only.
 */
export function OutcomesChart({ outcomes }: { outcomes: MetricsOutcomes }) {
  const total = OUTCOMES.reduce((sum, outcome) => sum + outcomes[outcome.key], 0);
  const data = OUTCOMES.map((outcome) => ({ ...outcome, value: outcomes[outcome.key] }));

  return (
    <>
      <h2 className="text-base font-semibold">{TITLE}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Resueltas por el bot: el bot respondió y ningún agente escribió.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-5">
        <div className="relative mx-auto h-[120px] w-[120px] shrink-0" aria-hidden>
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
          <span className="absolute inset-0 grid place-items-center text-2xl font-semibold tabular-nums">
            {share(outcomes.resolvedByBot, total)}%
          </span>
        </div>
        <ul aria-label={TITLE} className="grid min-w-[180px] flex-1 divide-y text-sm">
          {data.map((outcome) => (
            <li key={outcome.key} className="flex items-center justify-between gap-3 py-2">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2 w-2 rounded-full" style={{ background: outcome.color }} aria-hidden />
                {outcome.label}
              </span>
              <span className="font-semibold tabular-nums">
                {formatNumber(outcome.value)} · {share(outcome.value, total)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
