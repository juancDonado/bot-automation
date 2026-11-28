import { useTranslation } from 'react-i18next';
import type { PipelineMetrics } from '@/domain/metrics';
import { EmptyState } from '@/ui/components/query-states';
import { Card } from '@/ui/components/ui/card';
import { SERIES } from '@/ui/lib/chart-colors';
import { cn } from '@/ui/lib/cn';
import { formatDealValue, formatNumber } from '@/ui/lib/format';
import { stageName } from '@/ui/lib/stage-name';
import { TAG_DOTS } from '@/ui/lib/tag-colors';
import { KpiCard } from './kpi-card';

interface BarRow {
  key: string;
  label: string;
  /** Mark before the label that names the entity (the stage's own color); never on the bar. */
  dot?: string;
  count: number;
  /** Written after the count (the stage's value). */
  extra?: string;
}

/**
 * Magnitudes of one series as horizontal bars: one hue (the first series color), the numbers written
 * next to each bar, so the list doubles as its own table and nothing is read from color alone.
 */
function BarList({ title, rows, empty }: { title: string; rows: readonly BarRow[]; empty: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.key} title={`${row.label}: ${formatNumber(row.count)}${row.extra ? ` · ${row.extra}` : ''}`}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  {row.dot ? <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', row.dot)} aria-hidden /> : null}
                  <span className="truncate">{row.label}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold">{formatNumber(row.count)}</span>
                  {row.extra ? <span className="text-muted-foreground"> · {row.extra}</span> : null}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-muted" aria-hidden>
                <div
                  className="h-2 rounded-full"
                  style={{
                    width: `${(row.count / max) * 100}%`,
                    background: SERIES[0],
                    minWidth: row.count > 0 ? 4 : 0,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Ventas": how the pipeline converts in the period, what is open now and why deals are lost. */
export function SalesTab({ pipeline }: { pipeline: PipelineMetrics }) {
  const { t } = useTranslation();
  const money = (value: number) => formatDealValue(value.toFixed(2));
  const nothing =
    pipeline.open.count === 0 &&
    pipeline.won.count === 0 &&
    pipeline.lost.count === 0 &&
    pipeline.previousWon.count === 0;

  if (nothing) {
    return (
      <Card>
        <EmptyState message={t('dashboard.sales.empty')} />
      </Card>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t('dashboard.sales.conversion')}
          value={pipeline.conversionRate}
          previous={pipeline.previousConversionRate}
          format={(value) => `${value}%`}
          changeIn="points"
          hint={t('dashboard.sales.closed', { won: pipeline.won.count, lost: pipeline.lost.count })}
        />
        <KpiCard
          label={t('dashboard.sales.wonValue')}
          value={Number(pipeline.won.value)}
          previous={Number(pipeline.previousWon.value)}
          format={money}
        />
        <KpiCard label={t('dashboard.sales.won')} value={pipeline.won.count} previous={pipeline.previousWon.count} />
        <KpiCard
          label={t('dashboard.sales.openValue')}
          value={Number(pipeline.open.value)}
          format={money}
          hint={t('dashboard.sales.openCount', { count: pipeline.open.count })}
        />
      </div>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
        <Card className="min-h-0 overflow-y-auto p-6">
          <BarList
            title={t('dashboard.sales.byStage')}
            empty={t('dashboard.sales.noOpen')}
            rows={pipeline.openStages.map(({ stage, count, value }) => ({
              key: stage.id,
              label: stageName(stage, t),
              dot: TAG_DOTS[stage.color],
              count,
              extra: formatDealValue(value),
            }))}
          />
        </Card>
        <Card className="min-h-0 overflow-y-auto p-6">
          <BarList
            title={t('dashboard.sales.lossReasons')}
            empty={t('dashboard.sales.noLosses')}
            rows={pipeline.lossReasons.map(({ reason, count }) => ({
              key: reason ?? 'none',
              label: reason ? t(`pipeline.loss.reasons.${reason}`) : t('dashboard.sales.noReason'),
              count,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
