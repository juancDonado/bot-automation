import { useTranslation } from 'react-i18next';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { useId } from 'react';
import { percentChange } from '@/domain/metrics';
import { Badge, type BadgeTone } from '@/ui/components/ui/badge';
import { Card } from '@/ui/components/ui/card';
import { formatNumber } from '@/ui/lib/format';

interface KpiCardProps {
  label: string;
  value: number;
  /** Same number in the period right before. */
  previous: number;
  /** False when growing is bad news (hand-offs): the pill turns red on a rise. */
  higherIsBetter?: boolean;
}

/** One headline number with its variation as a pill. The trend is an icon + text, never color alone. */
export function KpiCard({ label, value, previous, higherIsBetter = true }: KpiCardProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const change = percentChange(value, previous);
  const Icon = change === null || change === 0 ? Minus : change > 0 ? TrendingUp : TrendingDown;
  const text =
    change === null
      ? t('dashboard.noPrevious')
      : change > 0
        ? `+${change}%`
        : change < 0
          ? `−${Math.abs(change)}%`
          : '0%';
  const good = change !== null && change !== 0 && change > 0 === higherIsBetter;
  const tone: BadgeTone = change === null || change === 0 ? 'neutral' : good ? 'ok' : 'bad';

  return (
    <Card role="group" aria-labelledby={labelId} className="p-5">
      <p id={labelId} className="text-sm font-medium text-muted-foreground">
        {label}
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[32px] font-semibold leading-none tracking-tight tabular-nums">
          {formatNumber(value)}
        </span>
        <Badge tone={tone} title={change === null ? undefined : t('dashboard.vsPrevious')} className="gap-1">
          <Icon className="h-3 w-3" aria-hidden />
          {text}
          {change !== null ? <span className="sr-only"> {t('dashboard.vsPrevious')}</span> : null}
        </Badge>
      </p>
    </Card>
  );
}
